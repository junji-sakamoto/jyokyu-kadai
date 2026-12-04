/**
 * 段階1 新規登録とログインの E2E（docs/テスト設計/06_E2E.md E1-01〜13、受け入れ条件 1章）。
 * 本物のサーバーとデータベースにつないで流す。
 */
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { toast } from './support/toast'
import { fillSignup, login, newUser, signup } from './support/users'

const logoutButton = (page: import('@playwright/test').Page) => page.getByRole('button', { name: 'ログアウト' })

test.describe('新規登録', () => {
  test('E1-01 新規登録すると、ログインした状態でタイムラインが開き、表示名がユーザー名と同じ', async ({ page }) => {
    const user = newUser()
    await signup(page, user)
    await expect(page.getByRole('heading', { level: 1, name: 'タイムライン' })).toBeVisible()
    await expect(logoutButton(page)).toBeVisible()
    await expect(toast(page)).toHaveText('アカウントを作りました')
    // 表示名は、今の画面にはまだ出ないので、サーバーに聞いて確かめる（同じブラウザの Cookie で）
    const me = await page.request.get('/api/auth/me')
    expect(await me.json()).toMatchObject({ username: user.username, displayName: user.username })
  })

  test('E1-02 パスワード（確認）が違うと「パスワードが一致しません」', async ({ page }) => {
    await page.goto('/signup')
    await fillSignup(page, { ...newUser(), confirm: 'password124' })
    await page.getByRole('button', { name: '登録する' }).click()
    await expect(page.getByText('パスワードが一致しません')).toBeVisible()
    await expect(page).toHaveURL(/\/signup$/)
  })

  test('E1-03 登録済みのメール、大文字と小文字だけが違う @ID では登録できず、項目の下に理由が出る', async ({ browser }) => {
    const user = newUser('dup')
    const first = await browser.newPage()
    await signup(first, user)
    await first.close()

    const page = await browser.newPage()
    await page.goto('/signup')
    await fillSignup(page, { ...user, email: user.email.toUpperCase(), username: user.username.toUpperCase() })
    await page.getByRole('button', { name: '登録する' }).click()
    await expect(page.getByText('このメールアドレスはすでに登録されています')).toBeVisible()
    await expect(page.getByText('このユーザー名はすでに使われています')).toBeVisible()
    await page.close()
  })

  test('E1-04 パスワードと @ID の決まり（境目）', async ({ page }) => {
    await page.goto('/signup')
    const button = page.getByRole('button', { name: '登録する' })
    const cases = [
      { password: 'pass123', message: 'パスワードは8文字以上、72文字以内で入力してください' },
      { password: 'a'.repeat(73), message: 'パスワードは8文字以上、72文字以内で入力してください' },
      { password: 'パスワード12345', message: 'パスワードには半角の英数字と記号だけが使えます' },
    ]
    for (const c of cases) {
      await fillSignup(page, { ...newUser(), password: c.password })
      await button.click()
      await expect(page.getByText(c.message)).toBeVisible()
    }
    await fillSignup(page, { ...newUser(), username: 'やまだ' })
    await button.click()
    await expect(page.getByText('ユーザー名には半角英数字と _ だけが使えます')).toBeVisible()
    await fillSignup(page, { ...newUser(), username: 'a'.repeat(21) })
    await button.click()
    await expect(page.getByText('ユーザー名は20文字以内で入力してください')).toBeVisible()

    // 72文字のパスワードと20文字の @ID は登録できる（8文字はほかのテストで登録している）
    const edge = newUser('edge')
    await fillSignup(page, { ...edge, username: edge.username.padEnd(20, 'x').slice(0, 20), password: 'a'.repeat(72) })
    await button.click()
    await expect(page).toHaveURL(/\/$/)
  })
})

test.describe('ログインとログアウト', () => {
  test('E1-05・06 まちがったパスワードでは文言が出て、正しければログインできる（メールの大文字と小文字は区別しない）', async ({ browser }) => {
    const user = newUser()
    const setupPage = await browser.newPage()
    await signup(setupPage, user)
    await setupPage.close()

    const page = await browser.newPage()
    await page.goto('/login')
    await login(page, user.email, 'wrong-pass')
    await expect(page.getByRole('alert')).toHaveText('メールアドレスまたはパスワードが違います')
    await expect(page.getByLabel('パスワード')).toHaveValue('')

    await login(page, user.email.toUpperCase(), user.password)
    await expect(page).toHaveURL(/\/$/)
    await expect(logoutButton(page)).toBeVisible()
    await page.close()
  })

  test('E1-07 ログアウトするとログイン画面。ブラウザの「戻る」でもタイムラインは見られない', async ({ page }) => {
    await signup(page, newUser())
    await logoutButton(page).click()
    await expect(page).toHaveURL(/\/login$/)
    await expect(toast(page).filter({ hasText: 'ログアウトしました' })).toBeVisible()
    await page.goBack()
    await expect(page).toHaveURL(/\/login/)
    await expect(page.getByRole('heading', { name: 'タイムライン' })).toHaveCount(0)
  })

  test('E1-08 ログインせずに URL を直接開くとログイン画面。ログインすると開こうとしていた画面が開く', async ({ browser }) => {
    const user = newUser()
    const setupPage = await browser.newPage()
    await signup(setupPage, user)
    await setupPage.close()

    const page = await browser.newPage()
    await page.goto('/?tab=following')
    await expect(page).toHaveURL(/\/login\?redirect=/)
    await login(page, user.email, user.password)
    await expect(page).toHaveURL(/\/\?tab=following$/)
    await page.close()
  })

  test('E1-09 Aさんと Bさんが、別々のブラウザで同時にログインできる', async ({ browser }) => {
    const a = await browser.newContext()
    const b = await browser.newContext()
    const pageA = await a.newPage()
    const pageB = await b.newPage()
    const userA = newUser('a')
    const userB = newUser('b')
    await signup(pageA, userA)
    await signup(pageB, userB)
    await pageA.reload()
    await pageB.reload()
    expect((await (await pageA.request.get('/api/auth/me')).json()).username).toBe(userA.username)
    expect((await (await pageB.request.get('/api/auth/me')).json()).username).toBe(userB.username)
    await a.close()
    await b.close()
  })
})

test.describe('ログインの守り', () => {
  test('E1-10 Cookie は HttpOnly で、JavaScript から読めない', async ({ page, context, browserName }) => {
    // サーバーが送る Cookie の決まり（どのブラウザでも同じ）
    const registered = page.waitForResponse((res) => res.url().endsWith('/api/auth/register'))
    await signup(page, newUser())
    const setCookies = (await (await registered).headersArray()).filter((h) => h.name.toLowerCase() === 'set-cookie')
    for (const name of ['access_token', 'refresh_token']) {
      const header = setCookies.find((h) => h.value.startsWith(`${name}=`))?.value ?? ''
      expect(header).toMatch(/;\s*HttpOnly/i)
      expect(header).toMatch(/;\s*SameSite=Strict/i)
    }
    // ブラウザが残した Cookie。Windows の Playwright の WebKit は SameSite を残せない
    // （Strict の Cookie を直接入れても None と読める。#55 で確かめた）ので、WebKit では SameSite を見ない
    const cookies = await context.cookies()
    for (const name of ['access_token', 'refresh_token']) {
      const cookie = cookies.find((c) => c.name === name)
      expect(cookie?.httpOnly).toBe(true)
      if (browserName !== 'webkit') expect(cookie?.sameSite).toBe('Strict')
    }
    expect(await page.evaluate(() => document.cookie)).not.toContain('token')
  })

  test('E1-11 アクセストークンが期限切れでも、ログインし直さずに使える（自動で出し直す）', async ({ page, context }) => {
    await signup(page, newUser())
    // 期限切れのトークンの代わりに、正しくないトークンに置きかえる（サーバーは同じ TOKEN_INVALID を返す）
    await context.addCookies([
      { name: 'access_token', value: 'expired', domain: 'localhost', path: '/api', httpOnly: true, sameSite: 'Strict' },
    ])
    await page.reload()
    await expect(logoutButton(page)).toBeVisible()
    const renewed = (await context.cookies()).find((c) => c.name === 'access_token')
    expect(renewed?.value).not.toBe('expired')
  })

  test('E1-12 ほかの送り元（Origin なし）から、データを変える頼みを送ると 403', async ({ playwright }) => {
    // ブラウザの外から送る頼み（Origin を付けない）
    const api = await playwright.request.newContext({ baseURL: 'http://localhost:5173' })
    const res = await api.post('/api/auth/login', { data: { email: 'a@example.com', password: 'password123' } })
    expect(res.status()).toBe(403)
    expect((await res.json()).code).toBe('ORIGIN_NOT_ALLOWED')
    await api.dispose()
  })
})

test.describe('アクセシビリティ', () => {
  const axe = (page: import('@playwright/test').Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])

  test('E1-13 ログイン・新規登録（エラーを出した状態）・タイムラインに、アクセシビリティの問題がない', async ({ page }) => {
    await page.goto('/login')
    await expect(page.getByLabel('メールアドレス')).toBeFocused()
    expect((await axe(page).analyze()).violations).toEqual([])

    await page.goto('/signup')
    await page.getByRole('button', { name: '登録する' }).click()
    await expect(page.getByText('メールアドレスを入力してください')).toBeVisible()
    expect((await axe(page).analyze()).violations).toEqual([])

    await signup(page, newUser())
    expect((await axe(page).analyze()).violations).toEqual([])
  })
})
