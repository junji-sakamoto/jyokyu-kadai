import { Injectable } from '@nestjs/common';
import { PhotosService } from '../photos/photos.service.js';
import { toReviewResponse, type ReviewPageResponse, type ReviewResponse } from './review.response.js';
import type { ReviewForViewer, ReviewWithUser } from './reviews.repository.js';
import type { ReviewPage } from './reviews.service.js';

/**
 * レビューを画面に返す形にする。写真があれば、期限付きの URL を付ける（docs/機能定義書/05_写真.md 4.4）。
 * タイムラインと本棚（プロフィールの窓口）の両方で使う（#86）
 */
@Injectable()
export class ReviewPresenter {
  constructor(private readonly photos: PhotosService) {}

  async present(review: ReviewWithUser | ReviewForViewer): Promise<ReviewResponse> {
    return toReviewResponse(review, await this.photos.urlFor(review.imageKey));
  }

  async presentPage(page: ReviewPage): Promise<ReviewPageResponse> {
    return { items: await Promise.all(page.items.map((review) => this.present(review))), nextCursor: page.nextCursor };
  }
}
