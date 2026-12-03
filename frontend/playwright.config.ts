import process from 'node:process'
import { defineConfig, devices } from '@playwright/test'

/**
 * ブラウザで画面を操作して確かめる（E2E）。npm run e2e で動かす。
 * 画面は、本番と同じ作り方（npm run build ＋ npm run preview）で出す（中級と同じ考え方）。
 * すでに 5173 で画面が動いていれば、それを使う。
 * https://playwright.dev/docs/test-configuration
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 30 * 1000,
  expect: { timeout: 5000 },
  // test.only を残したまま GitHub Actions で流したら、失敗にする
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'html',
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'on-first-retry',
  },
  // まずは Chromium だけ。ほかのブラウザとスマートフォンの幅は、画面が増えてから足す
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: 'npm run build && npm run preview',
    url: 'http://localhost:5173',
    reuseExistingServer: !process.env.CI,
    timeout: 120 * 1000,
  },
})
