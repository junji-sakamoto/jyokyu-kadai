import type { ReadingStatus } from '@/api/reviews'
import { countChars } from '@/utils/text'

/**
 * レビューの入力のチェック（docs/画面設計.md 13章、docs/機能定義書/02_読書レビューとタイムライン.md 4.1）。
 * 文言と文字数の数え方は、サーバー（backend/src/reviews/dto/review-input.dto.ts）と同じ。
 * 画面で先に確かめて、すぐ知らせる。最後に守るのはサーバー。
 */

export interface ReviewForm {
  bookTitle: string
  author: string
  /** 作る形では「読書中」を選んで開くので、空にはならない（サーバーの文言に合わせて確かめはする） */
  status: ReadingStatus | ''
  /** 0 は未選択 */
  rating: number
  body: string
}

/** 項目ごとのエラーの文言（問題のない項目は入らない）。並び順は、画面の欄の並びと同じ */
export type ReviewErrors = Partial<Record<keyof ReviewForm, string>>

export const BOOK_TITLE_MAX = 100
export const AUTHOR_MAX = 50
export const BODY_MAX = 1000
/** 残りの文字数がこの数以下になったら、色を変える（画面設計 12.2） */
export const BODY_WARN = 50

/** すべての項目を確かめ、問題のある項目の文言を返す */
export function validateReview(form: ReviewForm): ReviewErrors {
  const errors: ReviewErrors = {}

  const title = countChars(form.bookTitle)
  if (title === 0) errors.bookTitle = '書籍名を入力してください'
  else if (title > BOOK_TITLE_MAX) errors.bookTitle = '書籍名は100文字以内で入力してください'

  if (countChars(form.author) > AUTHOR_MAX) errors.author = '著者は50文字以内で入力してください'

  if (form.status !== 'READING' && form.status !== 'FINISHED') errors.status = 'ステータスを選んでください'

  if (!Number.isInteger(form.rating) || form.rating < 1 || form.rating > 5) errors.rating = '星評価を選んでください'

  const body = countChars(form.body)
  if (body === 0) errors.body = '感想を入力してください'
  else if (body > BODY_MAX) errors.body = `感想は1000文字以内にしてください（今は${body}文字）`

  return errors
}
