import process from 'node:process'
import { defineConfig, devices } from '@playwright/test'

/**
 * ブラウザで画面を操作して確かめる（E2E）。docs/テスト設計/06_E2E.md
 * - 画面からサーバー・データベースまでを通す。サーバー（3000）と画面（5173）は、動いていればそれを使い、なければ起動する
 * - 画面は、本番と同じ作り方（npm run build ＋ npm run preview）で出す（中級と同じ考え方）
 * - サーバーは組み立ててから起動する。接続情報は、手元はリポジトリの一番上の .env、GitHub Actions は環境変数
 * https://playwright.dev/docs/test-configuration
 */
export default defineConfig({
  testDir: './e2e',
  // 手元（Windows）だけ長く待つ。E2E を流しているあいだ、新しいつなぎを作った処理が約10秒止まることがある（#81）。
  // サーバー・画面・Chrome のどれでも起き、Linux の GitHub Actions では起きないので、CI は短いまま
  timeout: (process.env.CI ? 30 : 60) * 1000,
  expect: { timeout: process.env.CI ? 5000 : 15_000 },
  // test.only を残したまま GitHub Actions で流したら、失敗にする
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'html',
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'on-first-retry',
  },
  // 受け入れ条件は Chrome・Edge・Firefox で確かめる（npm run e2e:all-browsers）。GitHub Actions は Chromium だけ。
  // Safari は Windows で動かせないので、Playwright の WebKit で代わりに確かめる（非機能要件 1章。#55）
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'msedge', use: { ...devices['Desktop Edge'], channel: 'msedge' } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: [
    {
      command: 'npm --prefix ../backend run build && npm --prefix ../backend run start:prod',
      url: 'http://127.0.0.1:3000/health',
      reuseExistingServer: !process.env.CI,
      timeout: 180 * 1000,
    },
    {
      command: 'npm run build && npm run preview',
      url: 'http://localhost:5173',
      reuseExistingServer: !process.env.CI,
      timeout: 120 * 1000,
    },
  ],
})
