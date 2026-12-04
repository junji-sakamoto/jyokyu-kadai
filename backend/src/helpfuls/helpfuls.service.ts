import { Injectable } from '@nestjs/common';
import { AppException } from '../common/errors/app.exception.js';
import { ReviewsRepository } from '../reviews/reviews.repository.js';
import { HelpfulsRepository } from './helpfuls.repository.js';

/** 付けた・取り消したあとの状態（docs/機能定義書/03_参考になった.md 7章） */
export interface HelpfulState {
  helpfulCount: number;
  helpfulByMe: boolean;
}

/** 参考になった（docs/機能定義書/03_参考になった.md 4章） */
@Injectable()
export class HelpfulsService {
  constructor(
    private readonly helpfuls: HelpfulsRepository,
    private readonly reviews: ReviewsRepository,
  ) {}

  /** F-41 付ける。自分のレビューは SELF_ACTION、ないレビューは NOT_FOUND（4.1） */
  async mark(userId: bigint, reviewId: bigint): Promise<HelpfulState> {
    const review = await this.reviews.findById(reviewId);
    if (!review) throw new AppException('NOT_FOUND');
    if (review.userId === userId) throw new AppException('SELF_ACTION');
    return { helpfulCount: await this.countOrNotFound(this.helpfuls.add(userId, reviewId)), helpfulByMe: true };
  }

  /** F-42 取り消す。付けていなければ、何もせずに今の数を返す（4.2） */
  async unmark(userId: bigint, reviewId: bigint): Promise<HelpfulState> {
    return { helpfulCount: await this.countOrNotFound(this.helpfuls.remove(userId, reviewId)), helpfulByMe: false };
  }

  /** 確かめたあとでレビューが消されていたら NOT_FOUND */
  private async countOrNotFound(pending: Promise<number | null>): Promise<number> {
    const count = await pending;
    if (count === null) throw new AppException('NOT_FOUND');
    return count;
  }
}
