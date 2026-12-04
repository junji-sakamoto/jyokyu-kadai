import { toUserResponse, type UserResponse } from '../users/user.response.js';
import type { ReplyWithUser } from './replies.repository.js';

/** 画面に返す返信の形（docs/機能定義書/04_返信.md 7章）。ID は文字列、日時は世界標準時の ISO 8601 */
export interface ReplyResponse {
  id: string;
  reviewId: string;
  user: UserResponse;
  body: string;
  createdAt: string;
}

export interface ReplyPageResponse {
  items: ReplyResponse[];
  /** 続きの印。続きがなければ null */
  nextCursor: string | null;
}

/** 返信したときに返すもの（新しい返信数も一緒に） */
export interface CreatedReplyResponse {
  reply: ReplyResponse;
  replyCount: number;
}

export function toReplyResponse(reply: ReplyWithUser): ReplyResponse {
  return {
    id: reply.id.toString(),
    reviewId: reply.reviewId.toString(),
    user: toUserResponse(reply.user),
    body: reply.body,
    createdAt: reply.createdAt.toISOString(),
  };
}
