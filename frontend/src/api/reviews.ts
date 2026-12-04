import type { User } from './auth'
import { apiRequest } from './client'

/** 読書のステータス（READING＝読書中、FINISHED＝読了） */
export type ReadingStatus = 'READING' | 'FINISHED'

/**
 * サーバーが返すレビューの形（docs/機能定義書/02_読書レビューとタイムライン.md 7章）。
 * 日時は世界標準時の ISO 8601 の文字列。写真（photoUrl）は段階4、helpfulByMe は段階3で使う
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

/**
 * タイムライン「全体」（F-24、F-25）。初めは続きの印を送らない。
 * 続きの印は、サーバーから受け取ったものをそのまま送り返す（中身は読まない。機能定義書 02 4.4）
 */
export function fetchTimeline(cursor?: string | null): Promise<ReviewPage> {
  const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''
  return apiRequest<ReviewPage>('GET', `/reviews${query}`)
}

/** レビューの詳細（F-26）。ないときは 404（NOT_FOUND） */
export function fetchReview(id: string): Promise<Review> {
  return apiRequest<Review>('GET', `/reviews/${encodeURIComponent(id)}`)
}
