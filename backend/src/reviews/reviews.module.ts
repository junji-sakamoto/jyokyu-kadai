import { Module } from '@nestjs/common';
import { PhotosModule } from '../photos/photos.module.js';
import { ReviewPresenter } from './review-presenter.js';
import { ReviewsController } from './reviews.controller.js';
import { ReviewsRepository } from './reviews.repository.js';
import { ReviewsService } from './reviews.service.js';

/** 読書レビューとタイムライン（docs/機能定義書/02_読書レビューとタイムライン.md） */
@Module({
  imports: [PhotosModule],
  controllers: [ReviewsController],
  providers: [ReviewsService, ReviewsRepository, ReviewPresenter],
  // ReviewsRepository：参考になったと返信で、レビューがあるか・書いた人を確かめるのに使う（#59）
  // ReviewsService・ReviewPresenter：プロフィールの窓口で、本棚を出すのに使う（#86）
  exports: [ReviewsRepository, ReviewsService, ReviewPresenter],
})
export class ReviewsModule {}
