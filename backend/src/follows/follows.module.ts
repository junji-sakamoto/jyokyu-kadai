import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module.js';
import { FollowsController } from './follows.controller.js';
import { FollowsRepository } from './follows.repository.js';
import { FollowsService } from './follows.service.js';

/** フォロー（docs/機能定義書/06_プロフィール・本棚・フォロー.md 4.4、4.5） */
@Module({
  imports: [UsersModule],
  controllers: [FollowsController],
  providers: [FollowsService, FollowsRepository],
  // プロフィールの窓口で、フォロー数とつながりを数えるのに使う（#86）
  exports: [FollowsRepository],
})
export class FollowsModule {}
