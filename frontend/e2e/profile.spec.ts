/**
 * 段階5 プロフィール、本棚、フォローの E2E（docs/テスト設計/06_E2E.md E5-01〜13、受け入れ条件 5章）。
 * Aさんの画面で操作し、Bさん（と Cさん）は別のブラウザ（Cookie を分けた窓）から使う。
 * 用意だけのフォローは窓口へ直接送り、確かめたい操作は画面から行う。
 */
import { expect, test, type Page } from '@playwright/test'
import { axe } from './support/axe'
import { postReview, reviewId, reviewItem } from './support/reviews'
import { toast } from './support/toast'
import { another, start } from './support/users'

/** データを変える頼みを窓口へ直接送るときの送り元（付けないと 403。機能定義書 01 4.7） */
const ORIGIN = { Origin: 'http://localhost:5173' }

/** S-5 を開き、プロフィールと本棚を読み終わるまで待つ */
async function openProfile(page: Page, username: string) {
  await page.goto(`/users/${username}`)
  await expect(page.getByText(`@${username}`, { exact: true }).first()).toBeVisible()
  await expect(page.getByText('読み込み中…')).toHaveCount(0)
}

/** 用意のために、窓口へ直接フォローを送る */
async function followByApi(page: Page, username: string) {
  const res = await page.request.put(`/api/users/${username}/follow`, { headers: ORIGIN })
  expect(res.status()).toBe(200)
}

/** 本棚のタブ（「読書中 N」「読了 N」） */
const shelfTab = (page: Page, name: '読書中' | '読了') =>
  page.getByRole('navigation', { name: '本棚' }).getByRole('link', { name: new RegExp(`^${name} \\d+$`) })

/** 一覧に出ている書籍名（上から順に） */
const titles = (page: Page) => page.locator('article.review a.book-title').allTextContents()

/** 今の年月（日本の時刻）。プロフィールの「利用を始めた月」 */
function thisMonth(): string {
  const parts = new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', year: 'numeric', month: 'numeric' }).formatToParts(new Date())
  const get = (type: string) => parts.find((p) => p.type === type)?.value
  return `${get('year')}年${get('month')}月`
}

const followButton = (page: Page) => page.getByRole('button', { name: /^フォロー(中)?$/ })

test.describe('段階5 プロフィール、本棚、フォロー', () => {
  test('E5-01 レビューと返信の表示名を押すと、その人の S-5 が開く', async ({ page, browser }) => {
    const a = await start(page, 'pa')
    const title = `${a.username} 名前の本`
    await postReview(page, { bookTitle: title, body: 'Aさんの感想' })
    const id = await reviewId(reviewItem(page, title))

    // Bさんがタイムラインで Aさんの名前を押す
    const b = await another(browser, 'pb')
    await b.page.reload()
    await reviewItem(b.page, title).getByRole('link', { name: new RegExp(`@${a.username}$`) }).click()
    await expect(b.page).toHaveURL(new RegExp(`/users/${a.username}$`))
    await expect(b.page.getByRole('heading', { level: 1, name: a.username })).toBeVisible()

    // Bさんが返信し、Aさんが返信の名前を押す
    await b.page.goto(`/reviews/${id}`)
    await b.page.getByRole('textbox', { name: '返信を入力' }).fill('Bさんの返信')
    await b.page.getByRole('button', { name: '返信', exact: true }).click()
    await expect(toast(b.page)).toHaveText('返信しました')
    await page.goto(`/reviews/${id}`)
    await page.locator('article.reply').getByRole('link', { name: new RegExp(`@${b.user.username}$`) }).click()
    await expect(page).toHaveURL(new RegExp(`/users/${b.user.username}$`))
    await expect(page.getByRole('heading', { level: 1, name: b.user.username })).toBeVisible()
    await b.context.close()
  })

  test('E5-02 プロフィールに、表示名・@ID・自己紹介・利用を始めた月・フォロー数・フォロワー数・読了の冊数が出る', async ({ page, browser }) => {
    const a = await start(page, 'pa')
    await postReview(page, { bookTitle: `${a.username} 読書中`, body: '感想' })
    await postReview(page, { bookTitle: `${a.username} 読了`, status: 'FINISHED', body: '感想' })
    const patched = await page.request.patch('/api/me/profile', {
      headers: ORIGIN,
      data: { displayName: '読書家A', bio: '1行目\n2行目' },
    })
    expect(patched.status()).toBe(200)
    const b = await another(browser, 'pb')
    await followByApi(b.page, a.username)

    await openProfile(page, a.username)
    await expect(page.getByRole('heading', { level: 1, name: '読書家A' })).toBeVisible()
    await expect(page.getByText('1行目')).toHaveText('1行目\n2行目')
    await expect(page.getByText(`${thisMonth()}から利用しています`)).toBeVisible()
    await expect(page.getByRole('link', { name: '0 フォロー中' })).toBeVisible()
    await expect(page.getByRole('link', { name: '1 フォロワー' })).toBeVisible()
    await expect(page.getByText(/^読了 1冊$/)).toBeVisible()
    await b.context.close()
  })

  test('E5-03・06 本棚のタブの件数と並び。ステータスを変えるとすぐ変わる。選んだタブは URL に残る', async ({ page }) => {
    const a = await start(page, 'pa')
    const first = `${a.username} 本1`
    const second = `${a.username} 本2`
    await postReview(page, { bookTitle: first, body: '感想' })
    await postReview(page, { bookTitle: second, body: '感想' })

    await openProfile(page, a.username)
    await expect(shelfTab(page, '読書中')).toHaveText('読書中 2')
    await expect(shelfTab(page, '読書中')).toHaveAttribute('aria-current', 'page')
    await expect(page.locator('article.review')).toHaveCount(2)
    expect(await titles(page)).toEqual([`『${second}』`, `『${first}』`])

    // 新しい本2を先に読了にし、そのあと本1を読了にする（読了の並びは、投稿の順と逆になる）
    for (const [title, left] of [
      [second, 1],
      [first, 0],
    ] as const) {
      await reviewItem(page, title).getByRole('button', { name: '読了にする' }).click()
      await expect(toast(page)).toHaveText(`『${title}』を読了にしました`)
      await expect(reviewItem(page, title)).toHaveCount(0)
      await expect(shelfTab(page, '読書中')).toHaveText(`読書中 ${left}`)
      await expect(shelfTab(page, '読了')).toHaveText(`読了 ${2 - left}`)
    }
    await expect(page.getByText('読書中の本はありません')).toBeVisible()

    await shelfTab(page, '読了').click()
    await expect(page).toHaveURL(new RegExp(`/users/${a.username}\\?shelf=finished$`))
    await expect(page.locator('article.review')).toHaveCount(2)
    expect(await titles(page)).toEqual([`『${first}』`, `『${second}』`])

    // 読み込み直しても同じタブ。読書中に戻すと、読了のタブから外れる
    await page.reload()
    await expect(shelfTab(page, '読了')).toHaveAttribute('aria-current', 'page')
    await reviewItem(page, first).getByRole('button', { name: '読書中に戻す' }).click()
    await expect(reviewItem(page, first)).toHaveCount(0)
    await expect(shelfTab(page, '読書中')).toHaveText('読書中 1')
    await expect(shelfTab(page, '読了')).toHaveText('読了 1')
    await expect(page.getByText(/^読了 1冊$/)).toBeVisible()

    await shelfTab(page, '読書中').click()
    await expect(page).toHaveURL(/\?shelf=reading$/)
    await page.reload()
    await expect(shelfTab(page, '読書中')).toHaveAttribute('aria-current', 'page')
    await expect(page.locator('article.review')).toHaveCount(1)
    expect(await titles(page)).toEqual([`『${first}』`])
  })

  test('E5-04 表示名と自己紹介を変えると、S-5 とタイムラインの自分のレビューに出る', async ({ page }) => {
    const a = await start(page, 'pa')
    const title = `${a.username} 名前を変える本`
    await postReview(page, { bookTitle: title, body: '感想' })

    await openProfile(page, a.username)
    await page.getByRole('link', { name: 'プロフィールを編集' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'プロフィールを編集' })).toBeVisible()
    await expect(page.getByText(`${a.email}`)).toBeVisible()
    await page.getByRole('textbox', { name: '表示名' }).fill('新しい名前')
    await page.getByRole('textbox', { name: '自己紹介' }).fill('小説が好き')
    await page.getByRole('button', { name: '保存' }).click()
    await expect(toast(page)).toHaveText('プロフィールを保存しました')
    await expect(page).toHaveURL(new RegExp(`/users/${a.username}$`))
    await expect(page.getByRole('heading', { level: 1, name: '新しい名前' })).toBeVisible()
    await expect(page.getByText('小説が好き')).toBeVisible()

    await page.goto('/')
    await expect(reviewItem(page, title).getByRole('link', { name: new RegExp(`^新しい名前\\s*@${a.username}$`) })).toBeVisible()
  })

  test('E5-05 空の表示名、51文字の表示名、161文字の自己紹介は保存できない。50文字・160文字ちょうどは保存できる', async ({ page }) => {
    const a = await start(page, 'pa')
    await page.goto('/settings/profile')
    const name = page.getByRole('textbox', { name: '表示名' })
    const bio = page.getByRole('textbox', { name: '自己紹介' })
    const save = page.getByRole('button', { name: '保存' })
    await expect(name).toHaveValue(a.username)

    await name.fill('')
    await save.click()
    await expect(name).toHaveAccessibleDescription('表示名を入力してください')
    await expect(name).toBeFocused()

    await name.fill('あ'.repeat(51))
    await bio.fill('い'.repeat(161))
    await save.click()
    await expect(name).toHaveAccessibleDescription('表示名は50文字以内で入力してください')
    await expect(page.getByText('自己紹介は160文字以内で入力してください')).toBeVisible()
    await expect(page).toHaveURL(/\/settings\/profile$/)

    await name.fill('あ'.repeat(50))
    await bio.fill('い'.repeat(160))
    await expect(page.getByText('残り 0')).toBeVisible()
    await save.click()
    await expect(toast(page)).toHaveText('プロフィールを保存しました')
    await expect(page.getByRole('heading', { level: 1, name: 'あ'.repeat(50) })).toBeVisible()
  })

  test('E5-07・08 フォローすると数が増え、解除すると戻る。自分にはフォローボタンがなく、窓口でも 400', async ({ page, browser }) => {
    const a = await start(page, 'pa')
    const b = await another(browser, 'pb')
    const B = b.user.username

    await openProfile(page, B)
    await expect(page.getByRole('link', { name: '0 フォロワー' })).toBeVisible()
    await followButton(page).click()
    await expect(followButton(page)).toHaveText('フォロー中')
    await expect(page.getByRole('link', { name: '1 フォロワー' })).toBeVisible()
    await expect(toast(page)).toHaveText(`${B}さんをフォローしました`)
    await openProfile(page, a.username)
    await expect(page.getByRole('link', { name: '1 フォロー中' })).toBeVisible()

    // 解除は S-8 で確かめる。キャンセルでは何も変わらない
    await openProfile(page, B)
    await followButton(page).click()
    const dialog = page.getByRole('dialog', { name: `${B}さんのフォローを解除しますか？` })
    await dialog.getByRole('button', { name: 'キャンセル' }).click()
    await expect(followButton(page)).toHaveText('フォロー中')
    await followButton(page).click()
    await dialog.getByRole('button', { name: '解除する' }).click()
    await expect(followButton(page)).toHaveText('フォロー')
    await expect(page.getByRole('link', { name: '0 フォロワー' })).toBeVisible()
    await openProfile(page, a.username)
    await expect(page.getByRole('link', { name: '0 フォロー中' })).toBeVisible()

    // 自分のプロフィールにはボタンがない。窓口に直接送っても断る
    await expect(followButton(page)).toHaveCount(0)
    const self = await page.request.put(`/api/users/${a.username}/follow`, { headers: ORIGIN })
    expect(self.status()).toBe(400)
    expect(((await self.json()) as { code: string }).code).toBe('SELF_ACTION')
    await b.context.close()
  })

  test('E5-09・10 フォロー数・フォロワー数を押すと、フォローした日の新しい順の一覧が開く。フォローされていれば「フォローされています」', async ({ page, browser }) => {
    const a = await start(page, 'pa')
    const b = await another(browser, 'pb')
    const c = await another(browser, 'pc')
    const [A, B, C] = [a.username, b.user.username, c.user.username]
    await followByApi(page, B)
    await followByApi(page, C)
    await followByApi(b.page, A)
    await followByApi(c.page, A)

    await openProfile(page, A)
    await page.getByRole('link', { name: '2 フォロー中' }).click()
    await expect(page).toHaveURL(new RegExp(`/users/${A}/following$`))
    const rows = page.locator('li.user-row')
    await expect(rows).toHaveCount(2)
    // 後からフォローした Cさんが上
    await expect(rows.nth(0)).toContainText(`@${C}`)
    await expect(rows.nth(1)).toContainText(`@${B}`)
    // 2人とも Aさんをフォローしている
    await expect(rows.nth(0).getByText('フォローされています')).toBeVisible()
    await expect(rows.nth(0).getByRole('button', { name: 'フォロー中' })).toBeVisible()

    await page.getByRole('navigation', { name: 'フォロー' }).getByRole('link', { name: 'フォロワー' }).click()
    await expect(page).toHaveURL(new RegExp(`/users/${A}/followers$`))
    await expect(rows.nth(0)).toContainText(`@${C}`)
    await expect(rows.nth(1)).toContainText(`@${B}`)

    // Bさんの画面で Aさんの S-5 を開くと「フォローされています」。Aさんの画面で、フォローしていない人には出ない
    await openProfile(b.page, A)
    await expect(b.page.getByText('フォローされています')).toBeVisible()
    const d = await another(browser, 'pd')
    await openProfile(page, d.user.username)
    await expect(page.getByText('フォローされています')).toHaveCount(0)
    await Promise.all([b.context.close(), c.context.close(), d.context.close()])
  })

  test('E5-11・12 「フォロー中」のタブには自分とフォローしている人のレビューだけ。誰もフォローしていなければ案内', async ({ page, browser }) => {
    const a = await start(page, 'pa')
    const b = await another(browser, 'pb')
    const c = await another(browser, 'pc')
    const [mine, bs, cs] = [`${a.username} Aの本`, `${b.user.username} Bの本`, `${c.user.username} Cの本`]
    await postReview(page, { bookTitle: mine, body: '感想' })
    await postReview(b.page, { bookTitle: bs, body: '感想' })
    await postReview(c.page, { bookTitle: cs, body: '感想' })
    const hint = page.getByText('読書仲間をフォローすると、ここにレビューが表示されます')
    const tabs = page.getByRole('navigation', { name: 'タイムライン' })

    await page.goto('/')
    await tabs.getByRole('link', { name: 'フォロー中' }).click()
    await expect(page).toHaveURL(/\/\?tab=following$/)
    await expect(hint).toBeVisible()
    await expect(reviewItem(page, mine)).toBeVisible()
    await expect(reviewItem(page, bs)).toHaveCount(0)

    await followByApi(page, b.user.username)
    await page.reload()
    await expect(reviewItem(page, bs)).toBeVisible()
    await expect(reviewItem(page, mine)).toBeVisible()
    await expect(reviewItem(page, cs)).toHaveCount(0)
    await expect(hint).toHaveCount(0)

    await tabs.getByRole('link', { name: '全体' }).click()
    await expect(reviewItem(page, cs)).toBeVisible()
    await Promise.all([b.context.close(), c.context.close()])
  })

  test('E5-13 S-5・S-6・S-7 は横375px ではみ出さず、アクセシビリティの問題がない', async ({ page, browser }) => {
    const a = await start(page, 'pa')
    const b = await another(browser, 'pb')
    await postReview(page, { bookTitle: `${a.username} 幅の本`, body: '感想' })
    await b.page.request.patch('/api/me/profile', {
      headers: ORIGIN,
      data: { displayName: b.user.username, bio: '長い自己紹介です。'.repeat(10) },
    })
    await followByApi(b.page, a.username)
    await page.setViewportSize({ width: 375, height: 800 })
    const scan = () => axe(page).analyze()
    const noOverflow = async () =>
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

    await openProfile(page, a.username)
    await noOverflow()
    expect((await scan()).violations).toEqual([])

    await openProfile(page, b.user.username)
    await expect(followButton(page)).toBeVisible()
    await noOverflow()
    expect((await scan()).violations).toEqual([])

    await page.goto(`/users/${a.username}/followers`)
    await expect(page.locator('li.user-row')).toHaveCount(1)
    await noOverflow()
    expect((await scan()).violations).toEqual([])

    await page.goto('/settings/profile')
    await expect(page.getByRole('textbox', { name: '表示名' })).toHaveValue(a.username)
    await noOverflow()
    expect((await scan()).violations).toEqual([])
    await b.context.close()
  })

  test('E5-14 表示名と書籍名にマウスを重ねる・キーボードで選ぶと、すぐ吹き出しが出て、Esc で消える。375px でもはみ出さず、アクセシビリティの問題がない（#122）', async ({ page, browser }) => {
    const a = await start(page, 'pa')
    const title = `${a.username} 吹き出しの本`
    await postReview(page, { bookTitle: title, body: '感想' })
    const b = await another(browser, 'pb')
    await b.page.reload()
    const item = reviewItem(b.page, title)
    const nameLink = item.getByRole('link', { name: new RegExp(`@${a.username}$`) })
    const titleLink = item.getByRole('link', { name: `『${title}』` })
    const nameHint = item.getByRole('tooltip').filter({ hasText: 'フォローはここから' })
    const titleHint = item.getByRole('tooltip').filter({ hasText: '返信はここから' })
    await expect(nameHint).toBeHidden()

    // マウスを重ねるとすぐ出る。吹き出しの上へ動かしても消えない。Esc で消え、離して重ね直すとまた出る
    await nameLink.hover()
    await expect(nameHint).toBeVisible()
    await expect(nameHint).toHaveText(`${a.username}さんのページを開きます（フォローはここから）`)
    await nameHint.hover()
    await expect(nameHint).toBeVisible()
    expect((await axe(b.page).analyze()).violations).toEqual([])
    await b.page.keyboard.press('Escape')
    await expect(nameHint).toBeHidden()
    await b.page.mouse.move(0, 0)
    await nameLink.hover()
    await expect(nameHint).toBeVisible()
    await b.page.mouse.move(0, 0)
    await expect(nameHint).toBeHidden()

    // キーボードで選んでも出る。Esc で消える。WebKit は Tab でリンクへ移らない（Safari の初めの設定）ので、
    // キーを押してキーボードで操作している扱いにしてから、リンクを選ぶ
    await b.page.keyboard.press('Shift')
    await titleLink.focus()
    await expect(titleLink).toBeFocused()
    await expect(titleHint).toBeVisible()
    await b.page.keyboard.press('Escape')
    await expect(titleHint).toBeHidden()
    await titleLink.blur()

    // 横375px でも、吹き出しが画面からはみ出さない
    await b.page.setViewportSize({ width: 375, height: 800 })
    await titleLink.hover()
    await expect(titleHint).toBeVisible()
    const box = await titleHint.boundingBox()
    expect(box && box.x >= 0 && box.x + box.width <= 375).toBe(true)
    expect(await b.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await b.context.close()
  })
})
