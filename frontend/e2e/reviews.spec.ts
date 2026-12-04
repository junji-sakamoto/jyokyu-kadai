/**
 * 段階2 読書レビューとタイムラインの E2E（docs/テスト設計/06_E2E.md E2-01〜17、受け入れ条件 2章）。
 * 本物のサーバーとデータベースにつないで流す。データベースはほかのテストと共有なので、
 * 書籍名にテストのユーザーの名前を入れて、自分のレビューを見分ける。
 */
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Browser, type Page } from '@playwright/test'
import {
  fillReview,
  openWriteDialog,
  postReview,
  reviewDialog,
  reviewId,
  reviewItem,
  seedReviews,
  today,
} from './support/reviews'
import { newUser, signup, type TestUser } from './support/users'

/** 新しいユーザーで登録し、タイムラインを開いた状態にする */
async function start(page: Page, prefix = 'rv'): Promise<TestUser> {
  const user = newUser(prefix)
  await signup(page, user)
  await expect(page.getByRole('heading', { level: 1, name: 'タイムライン' })).toBeVisible()
  return user
}

/** 別のブラウザ（Cookie を分けた窓）で、もう1人を登録する */
async function another(browser: Browser, prefix: string) {
  const context = await browser.newContext()
  const page = await context.newPage()
  const user = await start(page, prefix)
  return { context, page, user }
}

/** 押せないボタンを押そうとする（押せないボタンは合図を出さないので、包んだ部品が受け取る。画面設計 13章） */
const pressGuarded = (page: Page) => reviewDialog(page).locator('.guard').click()

test.describe('投稿', () => {
  test('E2-01 全部の項目を入れて投稿すると、タイムラインの一番上に出て、お知らせが出る', async ({ page }) => {
    const user = await start(page)
    const dialog = await openWriteDialog(page)
    await expect(dialog.getByRole('textbox', { name: '書籍名' })).toBeFocused()
    await fillReview(dialog, { bookTitle: `${user.username} 星の王子さま`, author: 'サン＝テグジュペリ', status: 'FINISHED', rating: 5, body: '面白かった' })
    await dialog.getByRole('button', { name: '投稿する' }).click()
    await expect(page.getByRole('status')).toHaveText('レビューを投稿しました')
    await expect(dialog).toBeHidden()
    const first = page.locator('article.review').first()
    await expect(first.getByRole('link', { name: `『${user.username} 星の王子さま』` })).toBeVisible()
    await expect(first.getByText('サン＝テグジュペリ')).toBeVisible()
  })

  test('E2-02 書籍名・星評価・感想のどれかが空だと押せず、押そうとすると理由が出る。著者は空でも投稿できる', async ({ page }) => {
    const user = await start(page)
    const dialog = await openWriteDialog(page)
    const submit = dialog.getByRole('button', { name: '投稿する' })
    const cases = [
      { fields: { bookTitle: '', rating: 3, body: '感想' }, reason: '書籍名を入力してください' },
      { fields: { bookTitle: '本', body: '感想' }, reason: '星評価を選んでください' },
      { fields: { bookTitle: '本', rating: 3, body: '' }, reason: '感想を入力してください' },
    ]
    for (const c of cases) {
      await page.reload()
      const d = await openWriteDialog(page)
      await fillReview(d, c.fields)
      await expect(d.getByRole('button', { name: '投稿する' })).toBeDisabled()
      await expect(d.locator('.guard')).toHaveAttribute('title', c.reason)
      await pressGuarded(page)
      await expect(page.getByRole('status')).toHaveText(c.reason)
      await expect(d.locator('.field-error', { hasText: c.reason })).toBeVisible()
    }
    await page.reload()
    await postReview(page, { bookTitle: `${user.username} 著者なし`, author: '', body: '著者は空' })
    await expect(submit).toHaveCount(0)
    await expect(reviewItem(page, `${user.username} 著者なし`).locator('.book-author')).toHaveCount(0)
  })

  test('E2-03 書籍名100文字・感想1000文字ちょうどは投稿でき、101文字・1001文字は押せない。全角も絵文字も1文字', async ({ page }) => {
    const user = await start(page)
    const dialog = await openWriteDialog(page)
    const submit = dialog.getByRole('button', { name: '投稿する' })
    const title100 = (user.username + 'あ'.repeat(100)).slice(0, 100)
    await fillReview(dialog, { bookTitle: title100, rating: 4, body: '😀'.repeat(1000) })
    await expect(dialog.getByText('残り 0')).toBeVisible()
    await expect(submit).toBeEnabled()

    await fillReview(dialog, { bookTitle: `${title100}あ` })
    await expect(submit).toBeDisabled()
    await expect(dialog.locator('.guard')).toHaveAttribute('title', '書籍名は100文字以内で入力してください')
    await fillReview(dialog, { bookTitle: title100, body: '😀'.repeat(1001) })
    await expect(submit).toBeDisabled()
    await expect(dialog.locator('.guard')).toHaveAttribute('title', '感想は1000文字以内にしてください（今は1001文字）')

    await fillReview(dialog, { body: '👍'.repeat(1000) })
    await submit.click()
    await expect(page.getByRole('status')).toHaveText('レビューを投稿しました')
    await expect(reviewItem(page, title100)).toHaveCount(1)
  })

  test('E2-04 感想を入れるあいだ残りの文字数が出て、50以下で色が変わり、超えるとマイナスになる', async ({ page }) => {
    await start(page)
    const dialog = await openWriteDialog(page)
    const counter = dialog.locator('.counter')
    await expect(counter).toHaveText('残り 1000')
    const normal = await counter.evaluate((el) => getComputedStyle(el).color)
    await fillReview(dialog, { body: 'あ'.repeat(950) })
    await expect(counter).toHaveText('残り 50')
    expect(await counter.evaluate((el) => getComputedStyle(el).color)).not.toBe(normal)
    await fillReview(dialog, { body: 'あ'.repeat(1001) })
    await expect(counter).toHaveText('残り -1')
    await expect(counter).toHaveClass(/over/)
  })

  test('E2-05 星評価を、マウスでも矢印キーでも選べ、選んだ数が文字でも出る', async ({ page }) => {
    await start(page)
    const dialog = await openWriteDialog(page)
    const text = dialog.locator('.star-input .stars-text')
    await expect(text).toHaveText('未選択')
    await dialog.getByTitle('星3つ').click()
    await expect(dialog.getByRole('radio', { name: '星3つ' })).toBeChecked()
    await expect(text).toHaveText('星3つ')
    await dialog.getByRole('radio', { name: '星3つ' }).focus()
    await page.keyboard.press('ArrowRight')
    await expect(dialog.getByRole('radio', { name: '星4つ' })).toBeChecked()
    await expect(text).toHaveText('星4つ')
  })
})

test.describe('タイムラインとレビュー詳細', () => {
  test('E2-06 表示名、@ID、日時、書籍名、著者、星評価、ステータスの札（読了なら日付）が出る', async ({ page }) => {
    const user = await start(page)
    await postReview(page, { bookTitle: `${user.username} 表示`, author: '夏目漱石', status: 'FINISHED', rating: 5, body: '感想' })
    const item = reviewItem(page, `${user.username} 表示`)
    await expect(item.locator('.display-name')).toHaveText(user.username)
    await expect(item.locator('.handle')).toHaveText(`@${user.username}`)
    await expect(item.locator('time')).toHaveText('たった今')
    await expect(item.getByText('夏目漱石')).toBeVisible()
    await expect(item.getByRole('img', { name: '星5つ（5段階）' })).toBeVisible()
    await expect(item.getByText(`読了 ${today()}`)).toBeVisible()
  })

  test('E2-07 Aさんが投稿すると、Bさんが読み込み直したときに Bさんのタイムラインにも出る', async ({ page, browser }) => {
    const a = await start(page, 'a')
    const b = await another(browser, 'b')
    await postReview(page, { bookTitle: `${a.username} Aの本`, body: 'Aさんの感想' })
    await b.page.reload()
    await expect(reviewItem(b.page, `${a.username} Aの本`)).toBeVisible()
    await b.context.close()
  })

  test('E2-08 21件以上あると、最初は20件。スクロールで続きが出て、同じものは2回出ず、最後に「これ以上…」', async ({ page }) => {
    test.slow()
    const user = await start(page)
    await seedReviews(page, `${user.username} 件`, 21)
    await page.reload()
    const titles = page.locator('article.review a.book-title')
    await expect(titles).toHaveCount(20)
    const end = page.getByText('これ以上のレビューはありません')
    // データベースはほかのテストと共有なので、終わりまでスクロールを続ける
    for (let i = 0; i < 100 && !(await end.isVisible()); i++) {
      const before = await titles.count()
      await page.locator('.list-footer').last().scrollIntoViewIfNeeded()
      await expect.poll(async () => (await titles.count()) > before || (await end.isVisible())).toBe(true)
    }
    await expect(end).toBeVisible()
    const hrefs = await titles.evaluateAll((links) => links.map((a) => a.getAttribute('href')))
    expect(new Set(hrefs).size).toBe(hrefs.length)
    for (let i = 1; i <= 21; i++) await expect(reviewItem(page, `${user.username} 件 ${i}`)).toHaveCount(1)
  })

  test('E2-09 長い感想は5行までで「…… 続きを読む」。押すとレビュー詳細で全文が出る', async ({ page }) => {
    const user = await start(page)
    const text = Array.from({ length: 8 }, (_, i) => `${i + 1}行目の感想`).join('\n')
    await postReview(page, { bookTitle: `${user.username} 長い`, body: text })
    const item = reviewItem(page, `${user.username} 長い`)
    // 感想は1つの段落なので、5行で切られている（中身が見えている高さより大きい）ことで確かめる
    const body = item.locator('.review-body')
    expect(await body.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true)
    await item.getByRole('link', { name: '…… 続きを読む' }).click()
    await expect(page).toHaveURL(/\/reviews\/\d+$/)
    await expect(page.getByRole('heading', { level: 1, name: `『${user.username} 長い』` })).toBeVisible()
    await expect(page.getByText('8行目の感想')).toBeVisible()
  })
})

test.describe('自分のレビューを変える', () => {
  test('E2-10 「読了にする」で札が今日の読了に変わり、「読書中に戻す」で戻る。続けて押しても二重にならない', async ({ page }) => {
    const user = await start(page)
    await postReview(page, { bookTitle: `${user.username} 読了`, body: '感想' })
    const item = reviewItem(page, `${user.username} 読了`)
    await item.getByRole('button', { name: '読了にする' }).dblclick()
    await expect(item.getByText(`読了 ${today()}`)).toBeVisible()
    await expect(page.getByRole('status')).toHaveText(`『${user.username} 読了』を読了にしました`)
    const id = await reviewId(item)
    const finished = await (await page.request.get(`/api/reviews/${id}`)).json()
    expect(finished.status).toBe('FINISHED')

    await item.getByRole('button', { name: '読書中に戻す' }).click()
    await expect(item.getByText('読書中', { exact: true })).toBeVisible()
    expect((await (await page.request.get(`/api/reviews/${id}`)).json()).finishedAt).toBeNull()
  })

  test('E2-11 「編集」で今の内容が入って開き、保存するとタイムラインと詳細に出て「編集済み」。位置は変わらない', async ({ page }) => {
    const user = await start(page)
    await postReview(page, { bookTitle: `${user.username} 古い`, author: '著者A', rating: 2, body: '前の感想' })
    await postReview(page, { bookTitle: `${user.username} 新しい`, body: '感想' })
    const mine = () => page.locator('article.review a.book-title').filter({ hasText: user.username })
    await expect(mine()).toHaveText([`『${user.username} 新しい』`, `『${user.username} 古い』`])

    await reviewItem(page, `${user.username} 古い`).getByRole('button', { name: '編集' }).click()
    const dialog = reviewDialog(page)
    await expect(dialog.getByRole('heading', { name: 'レビューを編集' })).toBeVisible()
    await expect(dialog.getByRole('textbox', { name: '書籍名' })).toHaveValue(`${user.username} 古い`)
    await expect(dialog.getByRole('textbox', { name: '著者' })).toHaveValue('著者A')
    await expect(dialog.getByRole('radio', { name: '星2つ' })).toBeChecked()
    await expect(dialog.getByRole('textbox', { name: '感想' })).toHaveValue('前の感想')
    await fillReview(dialog, { bookTitle: `${user.username} 直した`, body: '直した感想' })
    await dialog.getByRole('button', { name: '保存' }).click()
    await expect(page.getByRole('status')).toHaveText('レビューを保存しました')
    await expect(mine()).toHaveText([`『${user.username} 新しい』`, `『${user.username} 直した』`])
    const item = reviewItem(page, `${user.username} 直した`)
    await expect(item.getByText('編集済み')).toBeVisible()

    await item.getByRole('link', { name: `『${user.username} 直した』` }).click()
    await expect(page.getByRole('heading', { level: 1, name: `『${user.username} 直した』` })).toBeVisible()
    await expect(page.getByText('直した感想')).toBeVisible()
    await expect(page.getByText('編集済み')).toBeVisible()
  })

  test('E2-12 書き換えたあとに「キャンセル」か Esc を押すと確認が出て、「破棄する」で元のまま', async ({ page }) => {
    const user = await start(page)
    await postReview(page, { bookTitle: `${user.username} 破棄`, body: '元の感想' })
    const discard = page.getByRole('dialog', { name: '入力した内容を破棄しますか？' })

    // 編集の形で「キャンセル」
    await reviewItem(page, `${user.username} 破棄`).getByRole('button', { name: '編集' }).click()
    const dialog = reviewDialog(page)
    await fillReview(dialog, { body: '書き換えた' })
    await dialog.getByRole('button', { name: 'キャンセル' }).click()
    await expect(discard).toBeVisible()
    await expect(discard.getByRole('button', { name: 'キャンセル' })).toBeFocused()
    // 確認の「キャンセル」なら、書いたまま残る
    await discard.getByRole('button', { name: 'キャンセル' }).click()
    await expect(dialog.getByRole('textbox', { name: '感想' })).toHaveValue('書き換えた')
    await dialog.getByRole('button', { name: 'キャンセル' }).click()
    await discard.getByRole('button', { name: '破棄する' }).click()
    await expect(dialog).toBeHidden()
    await expect(reviewItem(page, `${user.username} 破棄`).getByText('元の感想')).toBeVisible()

    // 作る形で Esc
    const write = await openWriteDialog(page)
    await fillReview(write, { bookTitle: '書きかけ' })
    await page.keyboard.press('Escape')
    await expect(discard).toBeVisible()
    await discard.getByRole('button', { name: '破棄する' }).click()
    await expect(write).toBeHidden()
    await expect(reviewItem(page, '書きかけ')).toHaveCount(0)
  })

  test('E2-13 確認のあとで消せる。確認で「キャンセル」を押すと消えない', async ({ page }) => {
    const user = await start(page)
    await postReview(page, { bookTitle: `${user.username} 削除`, body: '感想' })
    const item = reviewItem(page, `${user.username} 削除`)
    const id = await reviewId(item)
    const confirm = page.getByRole('dialog', { name: 'このレビューを削除しますか？ 返信と写真も消え、元に戻せません。' })

    await item.getByRole('button', { name: '削除' }).click()
    await confirm.getByRole('button', { name: 'キャンセル' }).click()
    await expect(item).toBeVisible()

    await item.getByRole('button', { name: '削除' }).click()
    await confirm.getByRole('button', { name: '削除する' }).click()
    await expect(page.getByRole('status')).toHaveText('レビューを削除しました')
    await expect(item).toHaveCount(0)
    await page.goto(`/reviews/${id}`)
    await expect(page.getByRole('heading', { name: 'このレビューは見つかりません' })).toBeVisible()
  })
})

test.describe('守り', () => {
  test('E2-14 Bさんには Aさんのレビューを直す・消すボタンが出ず、直接頼んでも 404 で変わらない', async ({ page, browser }) => {
    const a = await start(page, 'a')
    await postReview(page, { bookTitle: `${a.username} Aの本`, body: 'Aさんの感想' })
    const id = await reviewId(reviewItem(page, `${a.username} Aの本`))

    const b = await another(browser, 'b')
    const item = reviewItem(b.page, `${a.username} Aの本`)
    await expect(item).toBeVisible()
    // 出るのは「参考になった」のボタンだけ（#61）。直す・消すボタンは出ない
    await expect(item.getByRole('button')).toHaveCount(1)
    await expect(item.getByRole('button', { name: '参考になった 0件' })).toBeVisible()

    const headers = { Origin: 'http://localhost:5173' }
    const put = await b.page.request.put(`/api/reviews/${id}`, {
      headers,
      multipart: { bookTitle: '乗っ取り', author: '', status: 'READING', rating: '1', body: '書き換え' },
    })
    const patch = await b.page.request.patch(`/api/reviews/${id}/status`, { headers, data: { status: 'FINISHED' } })
    const del = await b.page.request.delete(`/api/reviews/${id}`, { headers })
    expect([put.status(), patch.status(), del.status()]).toEqual([404, 404, 404])
    const after = await (await page.request.get(`/api/reviews/${id}`)).json()
    expect(after).toMatchObject({ bookTitle: `${a.username} Aの本`, status: 'READING', body: 'Aさんの感想' })
    await b.context.close()
  })

  test('E2-15 書籍名や感想に <script> を書いても、文字のまま出て実行されない', async ({ page }) => {
    const dialogs: string[] = []
    page.on('dialog', (d) => {
      dialogs.push(d.message())
      void d.dismiss()
    })
    const user = await start(page)
    const script = '<script>alert(1)</script>'
    await postReview(page, { bookTitle: `${user.username}${script}`, body: script })
    const item = reviewItem(page, `${user.username}${script}`)
    await expect(item.locator('.review-body')).toHaveText(script)
    await expect(item.locator('script')).toHaveCount(0)
    await page.reload()
    await expect(item).toBeVisible()
    expect(dialogs).toEqual([])
  })

  test('E2-16 スマートフォンの幅でも横にはみ出さず、右下の ✏ でダイアログが開く', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 740 })
    const user = await start(page)
    await postReview(page, { bookTitle: `${user.username} スマホ`, author: 'とても長い著者の名前'.repeat(3), body: 'あ'.repeat(300) })
    // 切れ目のない英数字の書籍名・著者も、折り返してカードに収める（#63）
    await postReview(page, { bookTitle: `${user.username}${'abcdefghij'.repeat(6)}`, author: 'Abcdefghij'.repeat(5), body: '長い英数字' })
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(await overflow()).toBeLessThanOrEqual(0)

    const fab = page.locator('.fab')
    await expect(fab).toBeVisible()
    await expect(fab).toHaveAccessibleName('レビューを書く')
    await fab.click()
    const dialog = reviewDialog(page)
    await expect(dialog).toBeVisible()
    const box = await dialog.boundingBox()
    expect(box!.x).toBeGreaterThanOrEqual(0)
    expect(box!.x + box!.width).toBeLessThanOrEqual(375)
    expect(await overflow()).toBeLessThanOrEqual(0)
  })
})

test.describe('アクセシビリティ', () => {
  const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])

  test('E2-17 タイムライン（自分のレビューあり）、S-9（エラーを出した状態）、S-8、レビュー詳細に問題がない', async ({ page }) => {
    const user = await start(page)
    await postReview(page, { bookTitle: `${user.username} axe`, author: '著者', status: 'FINISHED', rating: 4, body: '感想' })
    expect((await axe(page).analyze()).violations).toEqual([])

    await openWriteDialog(page)
    await pressGuarded(page)
    await expect(reviewDialog(page).locator('.field-error', { hasText: '書籍名を入力してください' })).toBeVisible()
    expect((await axe(page).analyze()).violations).toEqual([])
    await page.keyboard.press('Escape')
    await expect(reviewDialog(page)).toBeHidden()

    await reviewItem(page, `${user.username} axe`).getByRole('button', { name: '削除' }).click()
    await expect(page.getByRole('dialog', { name: /このレビューを削除しますか/ })).toBeVisible()
    expect((await axe(page).analyze()).violations).toEqual([])
    await page.keyboard.press('Escape')

    await reviewItem(page, `${user.username} axe`).getByRole('link', { name: `『${user.username} axe』` }).click()
    await expect(page.getByRole('heading', { level: 1, name: `『${user.username} axe』` })).toBeVisible()
    expect((await axe(page).analyze()).violations).toEqual([])
  })
})
