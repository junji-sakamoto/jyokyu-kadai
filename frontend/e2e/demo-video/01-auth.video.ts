import { expect, test } from '@playwright/test'
import { caption, click, finish, pause, startRecording, type } from './support/demo'

/** 動画1：新規登録とログイン（機能一覧 F-01〜F-05） */
test('01 新規登録とログイン', async ({ browser }) => {
  const { context, page } = await startRecording(browser)
  // 撮るたびにちがう名前にする（同じ名前はもう使われているため）
  const username = `dokusho_${Date.now().toString(36).slice(-4)}`
  const email = `${username}@example.com`

  await page.goto('/signup')
  await caption(page, 'はじめての人は、新規登録から始めます', { low: true })

  await click(page, page.getByRole('button', { name: '登録する' }))
  await expect(page.getByText('メールアドレスを入力してください')).toBeVisible()
  await caption(page, '入力に誤りがあると、項目ごとに理由を出します', { low: true })

  await type(page, page.getByLabel('メールアドレス'), email)
  await type(page, page.getByLabel('パスワード', { exact: true }), 'password123')
  await type(page, page.getByLabel('パスワード（確認）'), 'password123')
  await type(page, page.getByLabel(/ユーザー名/), username)
  await caption(page, 'メールアドレス・パスワード・ユーザー名で登録します', { ms: 2000, low: true })
  await click(page, page.getByRole('button', { name: '登録する' }))

  await expect(page.getByRole('heading', { level: 1, name: 'タイムライン' })).toBeVisible()
  await caption(page, '登録するとログインした状態になり、タイムラインが開きます')
  await page.mouse.wheel(0, 500)
  await caption(page, 'みんなの読書レビューが、新しい順に並びます')
  await page.mouse.wheel(0, -500)
  await pause(page, 500)

  await click(page, page.getByRole('button', { name: 'ログアウト' }))
  await expect(page).toHaveURL(/\/login$/)
  await caption(page, 'ログアウトすると、ログインの画面に戻ります')

  await type(page, page.getByLabel('メールアドレス'), email)
  await type(page, page.getByLabel('パスワード'), 'password123')
  await click(page, page.getByRole('button', { name: 'ログイン' }))
  await expect(page.getByRole('heading', { level: 1, name: 'タイムライン' })).toBeVisible()
  await caption(page, 'ログインの状態は、7日のあいだ続きます')

  await finish(context, page, '01-auth')
})
