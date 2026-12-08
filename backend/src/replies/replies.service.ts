import { Injectable } from '@nestjs/common';
import { AppException } from '../common/errors/app.exception.js';
import { decodeCursor, encodeCursor } from '../common/pagination/keyset-cursor.js';
import { ReviewsRepository } from '../reviews/reviews.repository.js';
import { RepliesRepository, type CreatedReply, type ReplyWithUser } from './replies.repository.js';

/** 返信の一覧に一度に出す数（docs/機能定義書/04_返信.md 4.2） */
export const REPLY_PAGE_SIZE = 20;

export interface ReplyPage {
  items: ReplyWithUser[];
  nextCursor: string | null;
}

/**
 * 返信（docs/機能定義書/04_返信.md 4章）。消せるのは返信した人だけ。
 * 他人の返信は、あるかどうかを知られないように NOT_FOUND にする（機能一覧 3.1）
 */
@Injectable()
export class RepliesService {
  constructor(
    private readonly replies: RepliesRepository,
    private readonly reviews: ReviewsRepository,
  ) {}

  /**
   * F-32 返信の一覧（古い順）。1件多く読み、続きがあるかを知る。
   * 続きの印の形は、タイムラインと同じ（投稿日時と ID。機能定義書 02 4.4）
   */
  async list(reviewId: bigint, cursorText?: string): Promise<ReplyPage> {
    const cursor = cursorText === undefined ? null : decodeCursor(cursorText);
    if (!(await this.reviews.findById(reviewId))) throw new AppException('NOT_FOUND');
    const rows = await this.replies.findPage(reviewId, cursor, REPLY_PAGE_SIZE + 1);
    const items = rows.slice(0, REPLY_PAGE_SIZE);
    const last = rows.length > REPLY_PAGE_SIZE ? items.at(-1) : undefined;
    return { items, nextCursor: last ? encodeCursor(last) : null };
  }

  /** F-31 返信する。返信した人は、ログインしている人。レビューがないときは NOT_FOUND（4.1） */
  async create(userId: bigint, reviewId: bigint, body: string): Promise<CreatedReply> {
    const created = await this.replies.create(reviewId, userId, body);
    if (!created) throw new AppException('NOT_FOUND');
    return created;
  }

  /** F-33 返信を消す。新しい返信数を返す（4.3） */
  async delete(userId: bigint, id: bigint): Promise<number> {
    const replyCount = await this.replies.deleteOwn(id, userId);
    if (replyCount === null) throw new AppException('NOT_FOUND');
    return replyCount;
  }
}
