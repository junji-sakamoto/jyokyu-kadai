import type { User } from './auth'
import { apiRequest } from './client'

/** サーバーが返す返信の形（docs/機能定義書/04_返信.md 7章）。日時は世界標準時の ISO 8601 の文字列 */
export interface Reply {
  id: string
  reviewId: string
  user: User
  body: string
  createdAt: string
}

/** 返信の一覧の1回分（20件と、続きの印。続きがなければ null） */
export interface ReplyPage {
  items: Reply[]
  nextCursor: string | null
}

/** 返信したときに返るもの（作った返信と、新しい返信数） */
export interface CreatedReply {
  reply: Reply
  replyCount: number
}

/** F-32 返信の一覧（古い順）。続きの印は、受け取ったものをそのまま送り返す */
export function fetchReplies(reviewId: string, cursor?: string | null): Promise<ReplyPage> {
  const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''
  return apiRequest<ReplyPage>('GET', `/reviews/${encodeURIComponent(reviewId)}/replies${query}`)
}

/** F-31 返信する。レビューが消されていたら 404 */
export function createReply(reviewId: string, body: string): Promise<CreatedReply> {
  return apiRequest<CreatedReply>('POST', `/reviews/${encodeURIComponent(reviewId)}/replies`, { body })
}

/** F-33 自分の返信を消す。新しい返信数が返る */
export function deleteReply(replyId: string): Promise<{ replyCount: number }> {
  return apiRequest<{ replyCount: number }>('DELETE', `/replies/${encodeURIComponent(replyId)}`)
}
