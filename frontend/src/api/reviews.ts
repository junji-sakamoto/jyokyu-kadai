import type { User } from './auth'
import { apiRequest } from './client'

/** 読書のステータス（READING＝読書中、FINISHED＝読了） */
export type ReadingStatus = 'READING' | 'FINISHED'

/**
 * サーバーが返すレビューの形（docs/機能定義書/02_読書レビューとタイムライン.md 7章）。
 * 日時は世界標準時の ISO 8601 の文字列。photoUrl は写真を見せる期限付き（1時間）の URL で、写真がなければ null（機能定義書 05 4.4）
 */
export interface Review {
  id: string
  user: User
  bookTitle: string
  author: string | null
  rating: number
  status: ReadingStatus
  body: string
  photoUrl: string | null
  helpfulCount: number
  helpfulByMe: boolean
  replyCount: number
  finishedAt: string | null
  createdAt: string
  editedAt: string | null
}

/** タイムラインの1回分（20件と、続きの印。続きがなければ null） */
export interface ReviewPage {
  items: Review[]
  nextCursor: string | null
}

/** タイムラインのタブ（all＝全体、following＝自分とフォローしている人。機能定義書 02 4.3） */
export type TimelineTab = 'all' | 'following'

/**
 * タイムライン（F-24、F-25、F-30）。初めは続きの印を送らない。「全体」はタブを送らない（サーバーの決めた値が all）。
 * 続きの印は、サーバーから受け取ったものをそのまま送り返す（中身は読まない。機能定義書 02 4.4）
 */
export function fetchTimeline(cursor?: string | null, tab: TimelineTab = 'all'): Promise<ReviewPage> {
  const query = new URLSearchParams()
  if (tab === 'following') query.set('tab', 'following')
  if (cursor) query.set('cursor', cursor)
  const text = query.toString()
  return apiRequest<ReviewPage>('GET', `/reviews${text ? `?${text}` : ''}`)
}

/** レビューの詳細（F-26）。ないときは 404（NOT_FOUND） */
export function fetchReview(id: string): Promise<Review> {
  return apiRequest<Review>('GET', `/reviews/${encodeURIComponent(id)}`)
}

/** 投稿と修正で送るもの（docs/機能定義書/02_読書レビューとタイムライン.md 4.1） */
export interface ReviewInput {
  bookTitle: string
  author: string
  status: ReadingStatus
  rating: number
  body: string
  /** 付ける（差しかえる）写真。なければ送らない（機能定義書 05 4.3） */
  photo?: File
  /** 修正で今の写真を外すときだけ true */
  removePhoto?: boolean
}

/** multipart/form-data にする（サーバーの窓口がこの形で受け取る。7章） */
function toFormData(input: ReviewInput): FormData {
  const form = new FormData()
  form.append('bookTitle', input.bookTitle)
  form.append('author', input.author)
  form.append('status', input.status)
  form.append('rating', String(input.rating))
  form.append('body', input.body)
  if (input.photo) form.append('photo', input.photo)
  if (input.removePhoto) form.append('removePhoto', 'true')
  return form
}

/** F-21 投稿 */
export function createReview(input: ReviewInput): Promise<Review> {
  return apiRequest<Review>('POST', '/reviews', toFormData(input))
}

/** F-27 修正。変えない項目も含めて、すべて送る（丸ごと置きかえる） */
export function updateReview(id: string, input: ReviewInput): Promise<Review> {
  return apiRequest<Review>('PUT', `/reviews/${encodeURIComponent(id)}`, toFormData(input))
}

/** F-28 ステータスの変更。今と同じなら、サーバーは何も変えずに返す */
export function changeStatus(id: string, status: ReadingStatus): Promise<Review> {
  return apiRequest<Review>('PATCH', `/reviews/${encodeURIComponent(id)}/status`, { status })
}

/** F-29 削除（204） */
export function deleteReview(id: string): Promise<void> {
  return apiRequest<void>('DELETE', `/reviews/${encodeURIComponent(id)}`)
}
