import { toUserResponse, type UserResponse } from '../users/user.response.js';
import type { ReadingStatus } from './reading-status.js';
import type { ReviewForViewer, ReviewWithUser } from './reviews.repository.js';

/**
 * 画面に返すレビューの形（docs/機能定義書/02_読書レビューとタイムライン.md 7章）。
 * - ID は文字列、日時は世界標準時の ISO 8601 の文字列（データ設計 2.1）
 * - photoUrl：写真を見せる期限付きの URL（1時間）。写真がなければ null（機能定義書 05 4.4。#71）
 * - helpfulByMe：見ている人が「参考になった」を付けたか（#59）。投稿・修正・ステータスの変更は自分のレビューで、
 *   自分のレビューには付けられない（機能定義書 03 2章）ので、いつも false になる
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

/** photoUrl は、PhotosService.urlFor で作ったものを渡す */
export function toReviewResponse(review: ReviewWithUser | ReviewForViewer, photoUrl: string | null): ReviewResponse {
  return {
    id: review.id.toString(),
    user: toUserResponse(review.user),
    bookTitle: review.bookTitle,
    author: review.author,
    rating: review.rating,
    status: review.status,
    body: review.body,
    photoUrl,
    helpfulCount: review.helpfulCount,
    helpfulByMe: 'helpfulByMe' in review && review.helpfulByMe,
    replyCount: review.replyCount,
    finishedAt: review.finishedAt?.toISOString() ?? null,
    createdAt: review.createdAt.toISOString(),
    editedAt: review.editedAt?.toISOString() ?? null,
  };
}
