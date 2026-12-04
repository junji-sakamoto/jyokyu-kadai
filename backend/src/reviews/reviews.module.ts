import { Module } from '@nestjs/common';
import { ReviewsController } from './reviews.controller.js';
import { ReviewsRepository } from './reviews.repository.js';
import { ReviewsService } from './reviews.service.js';

/** 読書レビューとタイムライン（docs/機能定義書/02_読書レビューとタイムライン.md） */
@Module({
  controllers: [ReviewsController],
  providers: [ReviewsService, ReviewsRepository],
  // 参考になったと返信で、レビューがあるか・書いた人を確かめるのに使う（#59）
  exports: [ReviewsRepository],
})
export class ReviewsModule {}
