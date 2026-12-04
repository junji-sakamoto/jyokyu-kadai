import { Module } from '@nestjs/common';
import { ReviewsModule } from '../reviews/reviews.module.js';
import { HelpfulsController } from './helpfuls.controller.js';
import { HelpfulsRepository } from './helpfuls.repository.js';
import { HelpfulsService } from './helpfuls.service.js';

/** 参考になった（docs/機能定義書/03_参考になった.md） */
@Module({
  imports: [ReviewsModule],
  controllers: [HelpfulsController],
  providers: [HelpfulsService, HelpfulsRepository],
})
export class HelpfulsModule {}
