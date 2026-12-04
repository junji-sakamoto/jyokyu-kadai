import { toUserResponse, type UserResponse } from '../users/user.response.js';
import type { ReadingStatus } from './reading-status.js';
import type { ReviewWithUser } from './reviews.repository.js';

/**
 * 画面に返すレビューの形（docs/機能定義書/02_読書レビューとタイムライン.md 7章）。
 * - ID は文字列、日時は世界標準時の ISO 8601 の文字列（データ設計 2.1）
 * - 写真は段階4、「参考になった」を自分が付けたかは段階3で作る。それまでは photoUrl は null、helpfulByMe は false（#40）
 */
export interface ReviewResponse {
  id: string;
  user: UserResponse;
  bookTitle: string;
  author: string | null;
  rating: number;
  status: ReadingStatus;
  body: string;
  photoUrl: string | null;
  helpfulCount: number;
  helpfulByMe: boolean;
  replyCount: number;
  finishedAt: string | null;
  createdAt: string;
  editedAt: string | null;
}

export interface ReviewPageResponse {
  items: ReviewResponse[];
  /** 続きの印。続きがなければ null */
  nextCursor: string | null;
}

export function toReviewResponse(review: ReviewWithUser): ReviewResponse {
  return {
    id: review.id.toString(),
    user: toUserResponse(review.user),
    bookTitle: review.bookTitle,
    author: review.author,
    rating: review.rating,
    status: review.status,
    body: review.body,
    photoUrl: null,
    helpfulCount: review.helpfulCount,
    helpfulByMe: false,
    replyCount: review.replyCount,
    finishedAt: review.finishedAt?.toISOString() ?? null,
    createdAt: review.createdAt.toISOString(),
    editedAt: review.editedAt?.toISOString() ?? null,
  };
}
