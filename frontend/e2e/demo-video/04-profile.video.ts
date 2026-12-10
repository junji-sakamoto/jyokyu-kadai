import { expect, test } from '@playwright/test'
import { caption, click, finish, hover, loginAs, pause, startRecording, type } from './support/demo'

/** 動画4：本棚とフォロー、プロフィールの編集（機能一覧 F-60〜F-72） */
test('04 本棚とフォロー', async ({ browser }) => {
  const { context, page } = await startRecording(browser)
  const tabs = page.getByRole('navigation', { name: 'タイムライン' })

  await loginAs(page, 'hajimete')
  await click(page, tabs.getByRole('link', { name: 'フォロー中' }))
  await expect(page.getByText('読書仲間をフォローすると、ここにレビューが表示されます')).toBeVisible()
  await caption(page, 'まだ誰もフォローしていないので、「フォロー中」は空です')

  await click(page, tabs.getByRole('link', { name: '全体' }))
  const name = page.locator('article.review').first().locator('a.user-name')
  await expect(name).toBeVisible()
  await hover(page, name)
  await expect(page.getByRole('tooltip').filter({ visible: true })).toBeVisible()
  await caption(page, '名前にマウスをのせると、押すと何が起きるかを出します')
  await click(page, name)

  await expect(page.getByRole('navigation', { name: '本棚' })).toBeVisible()
  await caption(page, 'プロフィールと本棚。読書中と読了に分かれています')
  await click(page, page.getByRole('navigation', { name: '本棚' }).getByRole('link', { name: /^読書中/ }))
  await pause(page, 1200)

  const follow = page.getByRole('button', { name: /^フォロー(中)?$/ })
  await click(page, follow)
  await expect(follow).toHaveText('フォロー中')
  await caption(page, 'フォローすると、フォロワーの数が増えます')

  await click(page, page.getByRole('link', { name: 'ホーム' }))
  await click(page, tabs.getByRole('link', { name: 'フォロー中' }))
  await expect(page.locator('article.review').first()).toBeVisible()
  await caption(page, '「フォロー中」に、フォローした人のレビューが並ぶようになりました')

  await click(page, page.getByRole('link', { name: '自分の本棚' }))
  await click(page, page.getByRole('link', { name: 'プロフィールを編集' }))
  await caption(page, '自分のプロフィールは、表示名と自己紹介を直せます')
  const display = page.getByRole('textbox', { name: '表示名' })
  await display.fill('')
  await type(page, display, 'はじめての読書（多読家を見習い中）')
  await type(page, page.getByRole('textbox', { name: '自己紹介' }), '今年は月に2冊が目標です。')
  await click(page, page.getByRole('button', { name: '保存' }))
  await expect(page.getByRole('heading', { level: 1, name: 'はじめての読書（多読家を見習い中）' })).toBeVisible()
  await caption(page, '保存すると、プロフィールにすぐ出ます')

  await finish(context, page, '04-profile')
})
