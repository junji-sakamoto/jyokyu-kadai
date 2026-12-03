import { expect, type Page } from '@playwright/test'

/** テストのたびにちがうユーザー（手元の開発用のデータとぶつからないように） */
export function newUser(prefix = 'e2e') {
  const id = `${prefix}${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`.slice(0, 20)
  return { username: id, email: `${id}@example.com`, password: 'password123' }
}

export type TestUser = ReturnType<typeof newUser>

/** 新規登録画面で入力する（「登録する」は押さない） */
export async function fillSignup(page: Page, user: { email: string; password: string; confirm?: string; username: string }) {
  await page.getByLabel('メールアドレス').fill(user.email)
  await page.getByLabel('パスワード', { exact: true }).fill(user.password)
  await page.getByLabel('パスワード（確認）').fill(user.confirm ?? user.password)
  await page.getByLabel(/ユーザー名/).fill(user.username)
}

/** 新規登録して、タイムラインが開くまで待つ */
export async function signup(page: Page, user: TestUser) {
  await page.goto('/signup')
  await fillSignup(page, user)
  await page.getByRole('button', { name: '登録する' }).click()
  await expect(page).toHaveURL(/\/$/)
}

/** ログイン画面で入力してログインする */
export async function login(page: Page, email: string, password: string) {
  await page.getByLabel('メールアドレス').fill(email)
  await page.getByLabel('パスワード').fill(password)
  await page.getByRole('button', { name: 'ログイン' }).click()
}
