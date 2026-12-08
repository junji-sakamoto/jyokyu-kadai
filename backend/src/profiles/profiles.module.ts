import { Module } from '@nestjs/common';
import { FollowsModule } from '../follows/follows.module.js';
import { ReviewsModule } from '../reviews/reviews.module.js';
import { UsersModule } from '../users/users.module.js';
import { ProfilesController } from './profiles.controller.js';
import { ProfilesService } from './profiles.service.js';

/** プロフィールと本棚（docs/機能定義書/06_プロフィール・本棚・フォロー.md） */
@Module({
  imports: [UsersModule, FollowsModule, ReviewsModule],
  controllers: [ProfilesController],
  providers: [ProfilesService],
})
export class ProfilesModule {}
