/**
 * 段階3 参考になったと返信の E2E（docs/テスト設計/06_E2E.md E3-01〜14、受け入れ条件 3章）。
 * Aさんが書いたレビューに、Bさん（と Cさん）が別のブラウザ（Cookie を分けた窓）から参考になったを付け、返信する。
 * 数はサーバーにも聞いて、画面の数と同じかを確かめる。
 */
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Browser, type Page } from '@playwright/test'
import { fillReview, postReview, reviewDialog, reviewId, reviewItem } from './support/reviews'
import { toast } from './support/toast'
import { another, start, type TestUser } from './support/users'

/** データを変える頼みを窓口へ直接送るときの送り元（付けないと 403。機能定義書 01 4.7） */
const ORIGIN = { Origin: 'http://localhost:5173' }

/** Aさんが登録してレビューを1つ書き、Bさんも登録する */
async function setup(page: Page, browser: Browser) {
  const a = await start(page, 'sa')
  const title = `${a.username} 参考の本`
  await postReview(page, { bookTitle: title, body: 'Aさんの感想' })
  const id = await reviewId(reviewItem(page, title))
  const b = await another(browser, 'sb')
  return { a, title, id, b }
}

/** レビュー詳細（S-4）を開き、読み込み終わるまで待つ */
async function openDetail(page: Page, id: string, title: string) {
  await page.goto(`/reviews/${id}`)
  await expect(page.getByRole('heading', { level: 1, name: `『${title}』` })).toBeVisible()
  await expect(page.getByRole('region', { name: '返信の一覧' }).getByText('読み込み中…')).toBeHidden()
}

/** 画面のレビュー（詳細は1件だけ） */
const review = (page: Page) => page.locator('article.review')
const helpfulButton = (page: Page) => review(page).getByRole('button', { name: /参考になった/ })
const replyCountLabel = (page: Page, n: number) => review(page).getByLabel(`返信 ${n}件`)
const replyBox = (page: Page) => page.getByRole('textbox', { name: '返信を入力' })
const replyButton = (page: Page) => page.getByRole('button', { name: '返信', exact: true })
const replies = (page: Page) => page.locator('article.reply')

/** サーバーが持っている数（見ている人が付けたかも） */
async function counts(page: Page, id: string) {
  const body = (await (await page.request.get(`/api/reviews/${id}`)).json()) as {
    helpfulCount: number
    helpfulByMe: boolean
    replyCount: number
  }
  return { helpfulCount: body.helpfulCount, helpfulByMe: body.helpfulByMe, replyCount: body.replyCount }
}

/** 詳細で返信し、一覧に出るまで待つ */
async function reply(page: Page, text: string) {
  await replyBox(page).fill(text)
  await replyButton(page).click()
  await expect(toast(page)).toHaveText('返信しました')
  await expect(replies(page).last()).toContainText(text)
}

/** 参考になったを押し（Enter でも）、サーバーの返事が来るまで待つ（返事の前に次の操作をしないため） */
async function toggleHelpful(page: Page, press: () => Promise<void> = () => helpfulButton(page).click()) {
  await Promise.all([page.waitForResponse((r) => r.url().includes('/helpful')), press()])
}

/**
 * タイムラインでレビューを探す。同時に流れるほかのテストの投稿で最初の20件の外へ出ることがあるので、
 * 見つかるまで下へスクロールして続きを読み込む
 */
async function findOnTimeline(page: Page, title: string) {
  const item = reviewItem(page, title)
  await expect(async () => {
    if ((await item.count()) === 0) await page.mouse.wheel(0, 10_000)
    await expect(item).toBeVisible({ timeout: 1000 })
  }).toPass({ timeout: 20_000 })
  return item
}

const confirmDialog = (page: Page, name: RegExp) => page.getByRole('dialog', { name })

test.describe('参考になった', () => {
  test('E3-01・02 Bさんが押すと塗りつぶされて1増え、Aさんが読み込み直しても1。もう一度押すと取り消して1減る', async ({ page, browser }) => {
    const { title, id, b } = await setup(page, browser)
    await openDetail(b.page, id, title)
    await expect(helpfulButton(b.page)).toHaveAccessibleName('参考になった 0件')
    await expect(helpfulButton(b.page)).toHaveAttribute('aria-pressed', 'false')

    await toggleHelpful(b.page)
    await expect(helpfulButton(b.page)).toHaveAccessibleName('参考になった 1件')
    await expect(helpfulButton(b.page)).toHaveAttribute('aria-pressed', 'true')
    await expect(helpfulButton(b.page)).toHaveClass(/\bon\b/)

    await openDetail(page, id, title)
    await expect(review(page)).toContainText('参考になった 1')

    await toggleHelpful(b.page)
    await expect(helpfulButton(b.page)).toHaveAccessibleName('参考になった 0件')
    expect(await counts(b.page, id)).toMatchObject({ helpfulCount: 0, helpfulByMe: false })
    await b.context.close()
  })

  test('E3-03 素早く何度も押しても、数は2以上増えず、0より少なくならない。読み込み直した数と画面の数が合う', async ({ page, browser }) => {
    const { title, id, b } = await setup(page, browser)
    await openDetail(b.page, id, title)
    // 1回の動きのなかで6回押す（返事を待つあいだは送らないので、送るのは1回）
    await toggleHelpful(b.page, () =>
      helpfulButton(b.page).evaluate((el: HTMLElement) => {
        for (let i = 0; i < 6; i++) el.click()
      }),
    )
    await expect(helpfulButton(b.page)).toHaveAttribute('aria-disabled', 'false')
    expect((await counts(b.page, id)).helpfulCount).toBe(1)

    // 続けて何度も押す
    for (let i = 0; i < 7; i++) await helpfulButton(b.page).click({ delay: 0 })
    await expect(helpfulButton(b.page)).toHaveAttribute('aria-disabled', 'false')
    const server = await counts(b.page, id)
    expect([0, 1]).toContain(server.helpfulCount)
    expect(server.helpfulByMe).toBe(server.helpfulCount === 1)
    await b.page.reload()
    await expect(helpfulButton(b.page)).toContainText(`参考になった ${server.helpfulCount}`)
    await b.context.close()
  })

  test('E3-04 Aさんの画面では、自分のレビューの参考になったはボタンにならず数だけ。直接付ける頼みを送ると 400', async ({ page, browser }) => {
    const { title, id, b } = await setup(page, browser)
    await b.context.close()
    await expect(reviewItem(page, title).getByRole('button', { name: /参考になった/ })).toHaveCount(0)
    await expect(reviewItem(page, title).getByTitle('自分のレビューには付けられません')).toContainText('参考になった 0')
    const res = await page.request.put(`/api/reviews/${id}/helpful`, { headers: ORIGIN })
    expect(res.status()).toBe(400)
    expect(((await res.json()) as { code: string }).code).toBe('SELF_ACTION')
    expect((await counts(page, id)).helpfulCount).toBe(0)
  })

  test('E3-05 Bさんと Cさんが両方付けると2。それぞれの画面で、自分が付けたかが正しく出る', async ({ page, browser }) => {
    const { title, id, b } = await setup(page, browser)
    const c = await another(browser, 'sc')
    await openDetail(c.page, id, title)
    await openDetail(b.page, id, title)
    await toggleHelpful(b.page)
    await toggleHelpful(c.page)
    await expect(helpfulButton(c.page)).toHaveAccessibleName('参考になった 2件')
    await expect(helpfulButton(c.page)).toHaveAttribute('aria-pressed', 'true')

    await b.page.reload()
    await expect(helpfulButton(b.page)).toHaveAccessibleName('参考になった 2件')
    await expect(helpfulButton(b.page)).toHaveAttribute('aria-pressed', 'true')
    // Aさんは付けていないので、数だけ
    await openDetail(page, id, title)
    await expect(review(page)).toContainText('参考になった 2')
    expect(await counts(page, id)).toMatchObject({ helpfulCount: 2, helpfulByMe: false })
    // Cさんが取り消すと、Bさんの画面でも読み込み直すと1（Bさんは付けたまま）
    await toggleHelpful(c.page)
    await expect(helpfulButton(c.page)).toHaveAccessibleName('参考になった 1件')
    await expect(helpfulButton(c.page)).toHaveAttribute('aria-pressed', 'false')
    await b.page.reload()
    await expect(helpfulButton(b.page)).toHaveAccessibleName('参考になった 1件')
    await expect(helpfulButton(b.page)).toHaveAttribute('aria-pressed', 'true')
    await b.context.close()
    await c.context.close()
  })
})

test.describe('返信', () => {
  test('E3-06・08 Bさんが返信すると一覧の一番下に出て、返信数が1増える。古い順に、表示名・@ID・日時が出る', async ({ page, browser }) => {
    const { a, title, id, b } = await setup(page, browser)
    await openDetail(page, id, title)
    await expect(page.getByText('まだ返信はありません')).toBeVisible()
    await reply(page, 'Aさんの返信')
    await expect(replyCountLabel(page, 1)).toBeVisible()

    await openDetail(b.page, id, title)
    await reply(b.page, 'Bさんの返信')
    await expect(replyCountLabel(b.page, 2)).toBeVisible()
    await expect(replyBox(b.page)).toHaveValue('')

    await page.reload()
    await expect(replies(page)).toHaveCount(2)
    const check = async (index: number, user: TestUser, text: string) => {
      const item = replies(page).nth(index)
      await expect(item).toContainText(text)
      await expect(item.locator('.display-name')).toHaveText(user.username)
      await expect(item.locator('.handle')).toHaveText(`@${user.username}`)
      await expect(item.locator('time')).toHaveText('たった今')
      await expect(item.locator('time')).toHaveAttribute('title', /^\d{4}年\d{1,2}月\d{1,2}日 \d{1,2}:\d{2}$/)
    }
    await check(0, a, 'Aさんの返信')
    await check(1, b.user, 'Bさんの返信')
    expect((await counts(page, id)).replyCount).toBe(2)
    await b.context.close()
  })

  test('E3-07 空と281文字は送れず、理由が出る。280文字ちょうどは送れる。前後の空白は数えない', async ({ page, browser }) => {
    const { title, id, b } = await setup(page, browser)
    await openDetail(b.page, id, title)
    await expect(replyButton(b.page)).toBeDisabled()
    await b.page.locator('.reply-form .guard').click()
    await expect(toast(b.page)).toHaveText('返信を入力してください')

    await replyBox(b.page).fill('  \n  ')
    await expect(replyButton(b.page)).toBeDisabled()
    await replyBox(b.page).fill('あ'.repeat(281))
    await expect(b.page.getByText('残り -1')).toBeVisible()
    await expect(replyButton(b.page)).toBeDisabled()
    await expect(replyButton(b.page)).toHaveAccessibleDescription('280文字以内にしてください（今は281文字）')

    await replyBox(b.page).fill(`  ${'い'.repeat(280)}  `)
    await expect(b.page.getByText('残り 0')).toBeVisible()
    await replyButton(b.page).click()
    await expect(toast(b.page)).toHaveText('返信しました')
    await expect(replies(b.page)).toHaveCount(1)
    expect((await counts(b.page, id)).replyCount).toBe(1)
    await b.context.close()
  })

  test('E3-09 自分の返信は確認のあとで消せて、返信数が1減る。ほかの人の返信に「削除」は出ず、直接消す頼みは 404', async ({ page, browser }) => {
    const { title, id, b } = await setup(page, browser)
    await openDetail(page, id, title)
    await reply(page, 'Aさんの返信')
    await openDetail(b.page, id, title)
    await reply(b.page, 'Bさんの返信')

    // Bさんの画面：Aさんの返信には「削除」が出ない
    await expect(replies(b.page).filter({ hasText: 'Aさんの返信' }).getByRole('button', { name: '削除' })).toHaveCount(0)
    const list = (await (await b.page.request.get(`/api/reviews/${id}/replies`)).json()) as { items: { id: string; body: string }[] }
    const aReply = list.items.find((r) => r.body === 'Aさんの返信')
    const res = await b.page.request.delete(`/api/replies/${aReply?.id}`, { headers: ORIGIN })
    expect(res.status()).toBe(404)

    // キャンセルなら消えない。「削除する」で消える
    const mine = replies(b.page).filter({ hasText: 'Bさんの返信' })
    await mine.getByRole('button', { name: '削除' }).click()
    await confirmDialog(b.page, /この返信を削除しますか/).getByRole('button', { name: 'キャンセル' }).click()
    await expect(replies(b.page)).toHaveCount(2)
    await mine.getByRole('button', { name: '削除' }).click()
    await confirmDialog(b.page, /この返信を削除しますか/).getByRole('button', { name: '削除する' }).click()
    await expect(toast(b.page)).toHaveText('返信を削除しました')
    await expect(replies(b.page)).toHaveCount(1)
    await expect(replyCountLabel(b.page, 1)).toBeVisible()
    expect((await counts(b.page, id)).replyCount).toBe(1)
    await b.context.close()
  })
})

test.describe('レビューと数', () => {
  /** Bさんが参考になったを付けて返信した状態にする */
  async function withReactions(page: Page, browser: Browser) {
    const ctx = await setup(page, browser)
    await openDetail(ctx.b.page, ctx.id, ctx.title)
    await toggleHelpful(ctx.b.page)
    await expect(helpfulButton(ctx.b.page)).toHaveAccessibleName('参考になった 1件')
    await expect(helpfulButton(ctx.b.page)).toHaveAttribute('aria-pressed', 'true')
    await reply(ctx.b.page, 'Bさんの返信')
    return ctx
  }

  test('E3-10 返信と参考になったが付いたレビューを消すと、返信と参考になったも一緒に消える', async ({ page, browser }) => {
    // Aさんの画面は、投稿したあとのタイムラインのまま（読み込み直すと、同時に流れるテストの投稿で20件の外へ出ることがある）
    const { title, id, b } = await withReactions(page, browser)
    await reviewItem(page, title).getByRole('button', { name: '削除' }).click()
    await confirmDialog(page, /このレビューを削除しますか/).getByRole('button', { name: '削除する' }).click()
    await expect(toast(page)).toHaveText('レビューを削除しました')
    await expect(reviewItem(page, title)).toHaveCount(0)

    expect((await b.page.request.get(`/api/reviews/${id}`)).status()).toBe(404)
    expect((await b.page.request.get(`/api/reviews/${id}/replies`)).status()).toBe(404)
    // Bさんの画面に残っていた返信の欄から送っても、レビューは見つからない
    await replyBox(b.page).fill('消したあと')
    await replyButton(b.page).click()
    await expect(b.page.getByRole('heading', { level: 1, name: 'このレビューは見つかりません' })).toBeVisible()
    await b.context.close()
  })

  test('E3-11 タイムラインの参考になった数と返信数が、レビュー詳細の数と同じ', async ({ page, browser }) => {
    const { title, id, b } = await withReactions(page, browser)
    await b.page.goto('/')
    const item = await findOnTimeline(b.page, title)
    await expect(item.getByRole('button', { name: /参考になった/ })).toHaveAccessibleName('参考になった 1件')
    await expect(item.getByRole('button', { name: /参考になった/ })).toHaveAttribute('aria-pressed', 'true')
    await expect(item.getByRole('link', { name: '返信 1件' })).toBeVisible()
    await openDetail(b.page, id, title)
    await expect(helpfulButton(b.page)).toHaveAccessibleName('参考になった 1件')
    await expect(helpfulButton(b.page)).toHaveAttribute('aria-pressed', 'true')
    await expect(replyCountLabel(b.page, 1)).toBeVisible()
    await expect(replies(b.page)).toHaveCount(1)
    await b.context.close()
  })

  test('E3-12 返信と参考になったが付いたレビューを直しても、数と返信の一覧はそのまま', async ({ page, browser }) => {
    const { title, id, b } = await withReactions(page, browser)
    await openDetail(page, id, title)
    await review(page).getByRole('button', { name: '編集' }).click()
    await fillReview(reviewDialog(page), { body: '書き直した感想' })
    await reviewDialog(page).getByRole('button', { name: '保存' }).click()
    await expect(toast(page)).toHaveText('レビューを保存しました')
    await expect(review(page)).toContainText('書き直した感想')
    await expect(review(page)).toContainText('参考になった 1')
    await expect(replyCountLabel(page, 1)).toBeVisible()

    await page.reload()
    await expect(review(page)).toContainText('編集済み')
    await expect(review(page)).toContainText('参考になった 1')
    await expect(replies(page)).toHaveCount(1)
    await expect(replies(page).first()).toContainText('Bさんの返信')
    expect(await counts(page, id)).toMatchObject({ helpfulCount: 1, replyCount: 1 })
    await b.context.close()
  })
})

test.describe('キーボードとアクセシビリティ', () => {
  test('E3-13 キーボードだけで、参考になったを付け、返信できる', async ({ page, browser }) => {
    const { title, id, b } = await setup(page, browser)
    await b.context.close()
    const c = await another(browser, 'sk')
    await openDetail(c.page, id, title)
    await helpfulButton(c.page).focus()
    await toggleHelpful(c.page, () => c.page.keyboard.press('Enter'))
    await expect(helpfulButton(c.page)).toHaveAccessibleName('参考になった 1件')
    await expect(helpfulButton(c.page)).toHaveAttribute('aria-pressed', 'true')
    await expect(helpfulButton(c.page)).toBeFocused()

    await replyBox(c.page).focus()
    await c.page.keyboard.type('キーボードの返信')
    await c.page.keyboard.press('Tab')
    await expect(replyButton(c.page)).toBeFocused()
    await c.page.keyboard.press('Enter')
    await expect(toast(c.page)).toHaveText('返信しました')
    await expect(replies(c.page).last()).toContainText('キーボードの返信')
    await c.context.close()
  })

  test('E3-14 返信のあるレビュー詳細、返信を送れない理由を出した状態、返信の削除の確認に、アクセシビリティの問題がない', async ({ page, browser }) => {
    const { title, id, b } = await setup(page, browser)
    await b.context.close()
    const axe = () => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
    await openDetail(page, id, title)
    await reply(page, '自分の返信')
    expect((await axe()).violations).toEqual([])

    await replyBox(page).fill('あ'.repeat(281))
    await page.locator('.reply-form .guard').click()
    await expect(toast(page)).toHaveText('280文字以内にしてください（今は281文字）')
    expect((await axe()).violations).toEqual([])

    await replies(page).first().getByRole('button', { name: '削除' }).click()
    await expect(confirmDialog(page, /この返信を削除しますか/)).toBeVisible()
    expect((await axe()).violations).toEqual([])
  })
})
