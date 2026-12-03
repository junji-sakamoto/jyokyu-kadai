import { test, expect } from '@playwright/test'

test('はじめの画面を開くと、アプリの名前とタイムラインの見出しが出る', async ({ page }) => {
  await page.goto('/')

  await expect(page).toHaveTitle('読書記録 SNS')
  await expect(page.getByRole('link', { name: '読書記録 SNS' })).toBeVisible()
  await expect(page.getByRole('heading', { level: 1, name: 'タイムライン' })).toBeVisible()
})
