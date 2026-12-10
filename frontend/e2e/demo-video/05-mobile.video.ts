import { expect, test } from '@playwright/test'
import { MOBILE, caption, click, finish, loginAs, pause, startRecording } from './support/demo'

/** 動画5：スマートフォンの幅（390px）。続きの読み込み（非機能要件 5章、画面設計 2章） */
test('05 スマートフォンの幅', async ({ browser }) => {
  const { context, page } = await startRecording(browser, MOBILE)

  await loginAs(page, 'hon_no_mushi')
  await caption(page, 'スマートフォンの幅（390px）でも、同じ機能が使えます')

  const reviews = page.locator('article.review')
  await expect(reviews).toHaveCount(20)
  await caption(page, 'タイムラインは20件ずつ。下までスクロールすると、続きを読み込みます')
  for (let i = 0; i < 26; i++) {
    await page.mouse.wheel(0, 700)
    await pause(page, 160)
  }
  await expect(reviews).not.toHaveCount(20)
  await caption(page, `続きが読み込まれました（いま ${await reviews.count()}件）`)

  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }))
  await pause(page, 1200)
  await click(page, page.getByRole('button', { name: 'レビューを書く' }).filter({ visible: true }))
  const dialog = page.getByRole('dialog', { name: 'レビューを書く' })
  await expect(dialog).toBeVisible()
  await caption(page, 'レビューを書くボタンは、画面の右下の丸いボタンです')
  await click(page, dialog.getByRole('button', { name: 'キャンセル' }))
  await expect(dialog).toBeHidden()

  await click(page, page.getByRole('link', { name: '自分の本棚' }))
  await expect(page.getByRole('navigation', { name: '本棚' })).toBeVisible()
  await caption(page, '本棚やプロフィールも、狭い幅に合わせて並びます')
  await page.mouse.wheel(0, 600)
  await pause(page, 1500)

  await finish(context, page, '05-mobile')
})
