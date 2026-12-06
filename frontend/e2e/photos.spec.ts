/**
 * 段階4 写真の E2E（docs/テスト設計/06_E2E.md E4-01〜08、受け入れ条件 4章）。
 * 写真は S3（手元とGitHub Actions では LocalStack）に保存され、画面は期限付きの URL で出す。
 * S3 から消えたことは、前の URL を開くと 404 になることで確かめる（画面の部品に S3 の道具は入れない）。
 */
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import {
  choosePhoto,
  expectGoneFromS3,
  expectLoaded,
  keyPath,
  padTo,
  PHOTO_MAX_BYTES,
  photos,
  photoUrlOf,
  reviewPhoto,
  type PhotoFile,
} from './support/photos'
import { fillReview, openWriteDialog, reviewDialog, reviewId, reviewItem } from './support/reviews'
import { toast } from './support/toast'
import { another, start } from './support/users'

/** S-9 で写真を付けて投稿し、タイムラインの一番上に出るまで待つ。レビューの ID を返す */
async function postWithPhoto(page: Page, bookTitle: string, photo: PhotoFile = photos.jpeg()): Promise<string> {
  const dialog = await openWriteDialog(page)
  await fillReview(dialog, { bookTitle, rating: 4, body: '表紙の写真を付けた' })
  await choosePhoto(dialog, photo)
  await expect(dialog.getByRole('img', { name: '写真の下見' })).toBeVisible()
  await dialog.getByRole('button', { name: '投稿する' }).click()
  // 写真を縮めて S3 に置くので、初めの1回は時間がかかることがある（Firefox・WebKit）
  await expect(dialog).toBeHidden({ timeout: 15_000 })
  await expect(toast(page)).toHaveText('レビューを投稿しました')
  return reviewId(reviewItem(page, bookTitle))
}

/** 自分のレビューの詳細を開き、「編集」で S-9 を開く */
async function openEdit(page: Page, id: string, bookTitle: string): Promise<Locator> {
  await page.goto(`/reviews/${id}`)
  await expect(page.getByRole('heading', { level: 1, name: `『${bookTitle}』` })).toBeVisible()
  await page.getByRole('button', { name: '編集' }).click()
  const dialog = reviewDialog(page)
  await expect(dialog).toBeVisible()
  return dialog
}

const photoError = (dialog: Locator) => dialog.locator('#review-photo-error')

test.describe('段階4 写真', () => {
  test('E4-01 JPEG を付けて投稿すると、タイムライン（小さく）とレビュー詳細（大きく）に出る（4章 1）', async ({ page }) => {
    const user = await start(page, 'pa')
    const title = `${user.username} 写真の本`
    const id = await postWithPhoto(page, title)

    const small = reviewPhoto(reviewItem(page, title), title)
    await expectLoaded(small)
    const listWidth = (await small.boundingBox())?.width ?? 0

    await page.goto(`/reviews/${id}`)
    const large = reviewPhoto(page, title)
    await expectLoaded(large)
    expect((await large.boundingBox())?.width ?? 0).toBeGreaterThan(listWidth * 3)
  })

  test('E4-02 PNG・WebP も付けられる（4章 1）', async ({ page }) => {
    const user = await start(page, 'pb')
    for (const [kind, photo] of [
      ['PNG', photos.png()],
      ['WebP', photos.webp()],
    ] as const) {
      const title = `${user.username} ${kind}`
      await postWithPhoto(page, title, photo)
      await expectLoaded(reviewPhoto(reviewItem(page, title), title))
    }
  })

  test('E4-03 選んだ写真が下見に出る。「×」で外せ、「写真を変える」で選び直せる（4章 2）', async ({ page }) => {
    await start(page, 'pc')
    const dialog = await openWriteDialog(page)
    const preview = dialog.getByRole('img', { name: '写真の下見' })
    await expect(preview).toBeHidden()

    await choosePhoto(dialog, photos.png())
    await expectLoaded(preview)
    const first = await preview.getAttribute('src')
    await expect(dialog.getByRole('button', { name: '写真を変える' })).toBeVisible()

    // 「写真を変える」はファイルを選ぶ画面を開く
    const chooser = page.waitForEvent('filechooser')
    await dialog.getByRole('button', { name: '写真を変える' }).click()
    await (await chooser).setFiles(photos.webp())
    await expectLoaded(preview)
    expect(await preview.getAttribute('src')).not.toBe(first)

    await dialog.getByRole('button', { name: '写真を外す' }).click()
    await expect(preview).toBeHidden()
    await expect(dialog.getByRole('button', { name: '写真を選ぶ' })).toBeFocused()
  })

  test('E4-04 5MB を超える写真と GIF は付けられず、理由が出る。5MB ちょうどは付けられる（4章 3）', async ({ page }) => {
    const user = await start(page, 'pd')
    const dialog = await openWriteDialog(page)
    const preview = dialog.getByRole('img', { name: '写真の下見' })

    await choosePhoto(dialog, photos.gif())
    await expect(photoError(dialog)).toHaveText('写真は JPEG、PNG、WebP のどれかにしてください')
    await expect(preview).toBeHidden()

    await choosePhoto(dialog, padTo(photos.png(), PHOTO_MAX_BYTES + 1))
    await expect(photoError(dialog)).toHaveText('写真は5MBまでです')
    await expect(preview).toBeHidden()

    const title = `${user.username} 5MB ちょうど`
    await fillReview(dialog, { bookTitle: title, rating: 3, body: 'ちょうど5MB' })
    await choosePhoto(dialog, padTo(photos.png(), PHOTO_MAX_BYTES))
    await expect(photoError(dialog)).toBeHidden()
    await expect(preview).toBeVisible()
    await dialog.getByRole('button', { name: '投稿する' }).click()
    await expect(toast(page)).toHaveText('レビューを投稿しました')
    await expectLoaded(reviewPhoto(reviewItem(page, title), title))
  })

  test('E4-05 写真付きのレビューを消すと、S3 の写真も消える（4章 7）', async ({ page }) => {
    const user = await start(page, 'pe')
    const title = `${user.username} 消す本`
    const id = await postWithPhoto(page, title)
    const url = (await photoUrlOf(page.request, id)) ?? ''
    expect((await page.request.get(url)).status()).toBe(200)

    await reviewItem(page, title).getByRole('button', { name: '削除' }).click()
    await page.getByRole('dialog', { name: /このレビューを削除しますか/ }).getByRole('button', { name: '削除する' }).click()
    await expect(toast(page)).toHaveText('レビューを削除しました')
    await expectGoneFromS3(page.request, url)
  })

  test('E4-06 編集で写真を差しかえると古い写真が、外すとその写真が S3 から消える。「キャンセル」では何も変わらない（4章 8）', async ({ page }) => {
    const user = await start(page, 'pf')
    const title = `${user.username} 直す本`
    const id = await postWithPhoto(page, title)
    const first = (await photoUrlOf(page.request, id)) ?? ''

    // キャンセル：写真を外しかけても、破棄すれば何も変わらない
    let dialog = await openEdit(page, id, title)
    await expect(dialog.getByRole('img', { name: '写真の下見' })).toBeVisible()
    await dialog.getByRole('button', { name: '写真を外す' }).click()
    await dialog.getByRole('button', { name: 'キャンセル' }).click()
    await page.getByRole('dialog', { name: '入力した内容を破棄しますか？' }).getByRole('button', { name: '破棄する' }).click()
    await expect(dialog).toBeHidden()
    expect(keyPath(await photoUrlOf(page.request, id))).toBe(keyPath(first))
    expect((await page.request.get(first)).status()).toBe(200)

    // 差しかえる
    dialog = await openEdit(page, id, title)
    await choosePhoto(dialog, photos.png())
    await dialog.getByRole('button', { name: '保存' }).click()
    await expect(toast(page)).toHaveText('レビューを保存しました')
    const second = (await photoUrlOf(page.request, id)) ?? ''
    expect(keyPath(second)).not.toBe(keyPath(first))
    await expectGoneFromS3(page.request, first)
    await expectLoaded(reviewPhoto(page, title))

    // 外す
    dialog = await openEdit(page, id, title)
    await dialog.getByRole('button', { name: '写真を外す' }).click()
    await dialog.getByRole('button', { name: '保存' }).click()
    await expect(toast(page)).toHaveText('レビューを保存しました')
    await expect(reviewPhoto(page, title)).toBeHidden()
    expect(await photoUrlOf(page.request, id)).toBeNull()
    await expectGoneFromS3(page.request, second)
  })

  test('E4-07 Bさんの画面でも、Aさんが付けた写真が見える（4章 9）', async ({ page, browser }) => {
    const a = await start(page, 'pg')
    const title = `${a.username} みんなの本`
    const id = await postWithPhoto(page, title)

    const b = await another(browser, 'ph')
    await b.page.reload()
    await expectLoaded(reviewPhoto(reviewItem(b.page, title), title))
    await b.page.goto(`/reviews/${id}`)
    await expectLoaded(reviewPhoto(b.page, title))
    await b.context.close()
  })

  test('E4-08 写真の並べ方：パソコンでは書籍名の右、スマートフォンの幅では感想の上に横いっぱい。アクセシビリティの問題がない', async ({ page }) => {
    const user = await start(page, 'pi')
    const title = `${user.username} 並べ方`
    await postWithPhoto(page, title)
    const item = reviewItem(page, title)
    const photo = reviewPhoto(item, title)
    await expectLoaded(photo)
    const axe = () => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
    expect((await axe()).violations).toEqual([])

    const titleBox = await item.locator('.book-title').boundingBox()
    const photoBox = await photo.boundingBox()
    expect(photoBox?.x ?? 0).toBeGreaterThan((titleBox?.x ?? 0) + (titleBox?.width ?? 0))

    await page.setViewportSize({ width: 375, height: 800 })
    await expectLoaded(photo)
    const bodyBox = await item.locator('.review-body').boundingBox()
    const mobilePhoto = await photo.boundingBox()
    expect((mobilePhoto?.y ?? 0) + (mobilePhoto?.height ?? 0)).toBeLessThanOrEqual(bodyBox?.y ?? 0)
    expect(Math.abs((mobilePhoto?.width ?? 0) - (bodyBox?.width ?? 0))).toBeLessThan(2)

    // 写真を選んだダイアログと、理由が出たダイアログ
    const dialog = await openWriteDialog(page)
    await choosePhoto(dialog, photos.jpeg())
    expect((await axe()).violations).toEqual([])
    await choosePhoto(dialog, photos.gif())
    await expect(photoError(dialog)).toBeVisible()
    expect((await axe()).violations).toEqual([])
  })
})
