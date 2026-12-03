import { test, expect } from '@playwright/test'

// はじめの画面が、こわれずに出ることを確かめる（いちばん小さな確かめ）。
// 段階1の場面ごとの確かめは auth.spec.ts（docs/テスト設計/06_E2E.md）
test('はじめの画面を開くと、ログインしていないのでログイン画面が出る', async ({ page }) => {
  await page.goto('/')

  await expect(page).toHaveURL(/\/login$/)
  await expect(page).toHaveTitle('読書記録 SNS')
  await expect(page.getByRole('heading', { level: 1, name: '読書記録 SNS' })).toBeVisible()
  await expect(page.getByLabel('メールアドレス')).toBeFocused()
  await expect(page.getByRole('link', { name: '新規登録' })).toBeVisible()
  // ログインしていないときは、見出し（ログアウトのボタン）を出さない
  await expect(page.getByRole('button', { name: 'ログアウト' })).toHaveCount(0)
})

test('ほかの画面の URL を開いても、ログイン画面へ移し、戻り先を覚える', async ({ page }) => {
  await page.goto('/?tab=following')
  await expect(page).toHaveURL(/\/login\?redirect=/)
})
