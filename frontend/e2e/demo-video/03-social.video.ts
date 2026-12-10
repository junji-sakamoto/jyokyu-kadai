import { expect, test } from '@playwright/test'
import { caption, click, finish, loginAs, pause, reviewItem, startRecording, type } from './support/demo'

/** 動画3：参考になったと返信（機能一覧 F-30〜F-43） */
test('03 参考になったと返信', async ({ browser }) => {
  const { context, page } = await startRecording(browser)
  const title = '河童'

  await loginAs(page, 'bunko_neko')
  await click(page, page.getByRole('navigation', { name: 'タイムライン' }).getByRole('link', { name: 'フォロー中' }))
  const item = reviewItem(page, title)
  await expect(item).toBeVisible()
  await caption(page, 'フォローしている人のレビューに反応してみます')

  const helpful = item.getByRole('button', { name: /参考になった/ })
  await click(page, helpful)
  await expect(helpful).toHaveAttribute('aria-pressed', 'true')
  await caption(page, '「参考になった」を押すと、すぐに数が増えます')
  await click(page, helpful)
  await expect(helpful).toHaveAttribute('aria-pressed', 'false')
  await caption(page, 'もう一度押すと取り消せます')
  await click(page, helpful)
  await expect(helpful).toHaveAttribute('aria-pressed', 'true')
  await pause(page, 500)

  await click(page, item.getByRole('link', { name: `『${title}』`, exact: true }))
  await expect(page.getByRole('heading', { name: `『${title}』` })).toBeVisible()
  await caption(page, '書籍名を押すと、レビューの詳細と返信が見られます')

  const box = page.getByRole('textbox', { name: '返信を入力' })
  await type(page, box, '後半の皮肉がまた効いてきますよ。ゆっくり読んでください。')
  await caption(page, '返信は280文字まで。残りの文字数を出します')
  await click(page, page.getByRole('button', { name: '返信', exact: true }))
  const replies = page.getByRole('region', { name: '返信の一覧' })
  await expect(replies.getByText('後半の皮肉がまた効いてきますよ。')).toBeVisible()
  await caption(page, '返信は一覧に加わります。自分の返信は削除もできます')

  await finish(context, page, '03-social')
})
