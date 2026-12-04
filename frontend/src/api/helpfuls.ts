import { apiRequest } from './client'

/** 付けた・取り消したあとの状態（docs/機能定義書/03_参考になった.md 7章） */
export interface HelpfulState {
  helpfulCount: number
  helpfulByMe: boolean
}

const path = (reviewId: string) => `/reviews/${encodeURIComponent(reviewId)}/helpful`

/** F-41 参考になったを付ける。すでに付けていても、そのまま今の数が返る */
export function markHelpful(reviewId: string): Promise<HelpfulState> {
  return apiRequest<HelpfulState>('PUT', path(reviewId))
}

/** F-42 取り消す。付けていなくても、そのまま今の数が返る */
export function unmarkHelpful(reviewId: string): Promise<HelpfulState> {
  return apiRequest<HelpfulState>('DELETE', path(reviewId))
}
