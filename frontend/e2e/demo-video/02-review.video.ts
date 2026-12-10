import { expect, test } from '@playwright/test'
import { caption, click, coverPhoto, finish, loginAs, pause, reviewItem, startRecording, type } from './support/demo'

/** 動画2：レビューの投稿・編集・読了・削除（機能一覧 F-10〜F-16、写真 F-50〜F-55） */
test('02 レビューの投稿', async ({ browser }) => {
  const photo = await coverPhoto(browser, '雪国', '#3b5b8c')
  const { context, page } = await startRecording(browser)
  const title = '雪国'

  await loginAs(page, 'yomu_hana')
  await caption(page, '読んでいる本のレビューを書いてみます')

  await click(page, page.getByRole('button', { name: 'レビューを書く' }).filter({ visible: true }))
  const dialog = page.getByRole('dialog', { name: 'レビューを書く' })
  await expect(dialog).toBeVisible()
  await caption(page, '書籍名・著者・ステータス・星・感想を入れます')

  await type(page, dialog.getByRole('textbox', { name: '書籍名' }), title)
  await type(page, dialog.getByRole('textbox', { name: '著者' }), '川端康成')
  await click(page, dialog.getByText('読書中', { exact: true }))
  await click(page, dialog.getByTitle('星4つ'))
  await type(
    page,
    dialog.getByRole('textbox', { name: '感想' }),
    '国境の長いトンネルを抜けると、の一文から一気に雪の世界へ。冬の夜に少しずつ読んでいます。',
  )
  await caption(page, '感想は1000文字まで。残りの文字数を下に出します')

  await dialog.locator('#review-photo-input').setInputFiles(photo)
  await expect(dialog.getByRole('img', { name: '写真の下見' })).toBeVisible()
  await caption(page, '写真を1枚付けられます（JPEG・PNG・WebP、5MBまで）。下見で確かめられます')
  await caption(page, '写真の位置情報は、サーバーで消してから保存します')

  await click(page, dialog.getByRole('button', { name: '投稿する' }))
  await expect(dialog).toBeHidden()
  const item = reviewItem(page, title)
  await expect(item).toBeVisible()
  await caption(page, '投稿すると、タイムラインのいちばん上に出ます')

  await click(page, item.getByRole('button', { name: '編集' }))
  const edit = page.getByRole('dialog', { name: 'レビューを編集' })
  await expect(edit).toBeVisible()
  await caption(page, '自分のレビューは、あとから直せます')
  await click(page, edit.getByTitle('星5つ'))
  await type(page, edit.getByRole('textbox', { name: '感想' }), '駒子の生き方が忘れられません。')
  await click(page, edit.getByRole('button', { name: '保存' }))
  await expect(edit).toBeHidden()
  await expect(item.getByText('編集済み')).toBeVisible()
  await caption(page, '直したレビューには「編集済み」と出ます')

  await click(page, item.getByRole('button', { name: '読了にする' }))
  await expect(item.getByRole('button', { name: '読書中に戻す' })).toBeVisible()
  await caption(page, '読み終えたら「読了にする」。読み終えた日が付き、本棚の「読了」に移ります')

  await click(page, item.getByRole('button', { name: '削除' }))
  const confirm = page.getByRole('dialog', { name: /このレビューを削除しますか/ })
  await expect(confirm).toBeVisible()
  await caption(page, '削除は、確かめてから行います')
  await click(page, confirm.getByRole('button', { name: '削除する' }))
  await expect(item).toHaveCount(0)
  await caption(page, 'レビューと写真、参考になったと返信も一緒に消えます')
  await pause(page, 300)

  await finish(context, page, '02-review')
})
