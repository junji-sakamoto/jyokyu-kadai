import { defineConfig, devices } from '@playwright/test'

/**
 * README に載せる、機能ごとの動画を撮る（#130）。npm run demo:video
 * - E2E（playwright.config.ts）とは別。ファイル名が *.video.ts なので、npm run e2e と CI には入らない
 * - 見本のデータ（backend の npm run demo:seed・demo:seed:many）を入れた手元のサーバーと画面を使う。
 *   サーバー（3000）と画面（5173）は先に起動しておく（ここでは起動しない）
 * - 1本ずつ順に撮る（同時に撮ると、動きがぎこちなくなるため）
 */
export default defineConfig({
  testDir: './e2e/demo-video',
  testMatch: '*.video.ts',
  outputDir: './test-results/demo-video-runs',
  timeout: 5 * 60 * 1000,
  expect: { timeout: 15_000 },
  workers: 1,
  fullyParallel: false,
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: 'http://localhost:5173',
  },
})
