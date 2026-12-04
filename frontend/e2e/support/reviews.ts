import { expect, type Locator, type Page } from '@playwright/test'
import { toast } from './toast'

/** 段階2 のレビューの E2E で使う手伝い（docs/テスト設計/06_E2E.md。#55） */

export interface ReviewFields {
  bookTitle: string
  author?: string
  status?: 'READING' | 'FINISHED'
  rating?: number
  body: string
}

/** 今日の日付を、札と同じ形（日本の時刻の「12月4日」）で返す */
export function today(): string {
  return new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', month: 'long', day: 'numeric' }).format(new Date())
}

/** S-9（作る形・編集の形） */
export const reviewDialog = (page: Page) => page.getByRole('dialog', { name: /^レビューを(書く|編集)$/ })

/** 書籍名で、一覧のレビューを探す */
export const reviewItem = (page: Page, bookTitle: string) =>
  page.locator('article.review').filter({ has: page.getByRole('link', { name: `『${bookTitle}』`, exact: true }) })

/** 「レビューを書く」で S-9 を開く（パソコンは上のボタン、スマートフォンの幅は ✏。見えている方を押す） */
export async function openWriteDialog(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'レビューを書く' }).filter({ visible: true }).click()
  const dialog = reviewDialog(page)
  await expect(dialog).toBeVisible()
  return dialog
}

/** S-9 に入れる（入れない項目はそのまま）。星は、利用者と同じように星（ラベル）を押す */
export async function fillReview(dialog: Locator, fields: Partial<ReviewFields>): Promise<void> {
  if (fields.bookTitle !== undefined) await dialog.getByRole('textbox', { name: '書籍名' }).fill(fields.bookTitle)
  if (fields.author !== undefined) await dialog.getByRole('textbox', { name: '著者' }).fill(fields.author)
  if (fields.status) await dialog.getByRole('radio', { name: fields.status === 'READING' ? '読書中' : '読了' }).check()
  if (fields.rating) await dialog.getByTitle(`星${fields.rating}つ`).click()
  if (fields.body !== undefined) await dialog.getByRole('textbox', { name: '感想' }).fill(fields.body)
}

/** 画面から投稿し、タイムラインの一番上に出るまで待つ */
export async function postReview(page: Page, fields: ReviewFields): Promise<void> {
  const dialog = await openWriteDialog(page)
  await fillReview(dialog, { rating: 3, ...fields })
  await dialog.getByRole('button', { name: '投稿する' }).click()
  await expect(dialog).toBeHidden()
  await expect(toast(page)).toHaveText('レビューを投稿しました')
  await expect(page.locator('article.review').first().getByRole('link', { name: `『${fields.bookTitle}』`, exact: true })).toBeVisible()
}

/** 詳細へのリンクから、レビューの ID を読む */
export async function reviewId(item: Locator): Promise<string> {
  const href = await item.locator('a.book-title').getAttribute('href')
  const id = href?.split('/').pop()
  if (!id) throw new Error('レビューの ID が読めません')
  return id
}

/**
 * たくさんのレビューの用意だけは、窓口へ直接送って作る（画面で21回入れると遅いため）。
 * 同じブラウザの Cookie を使い、画面と同じ送り元（Origin）を付ける（付けないと 403。機能定義書 01 4.7）
 */
export async function seedReviews(page: Page, prefix: string, count: number): Promise<void> {
  for (let i = 1; i <= count; i++) {
    const res = await page.request.post('/api/reviews', {
      headers: { Origin: 'http://localhost:5173' },
      multipart: { bookTitle: `${prefix} ${i}`, author: '', status: 'READING', rating: '3', body: `${i}冊目の感想` },
    })
    expect(res.status()).toBe(201)
  }
}
