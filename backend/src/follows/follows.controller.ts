import { Controller, Delete, Get, HttpCode, HttpStatus, Param, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { User } from '../generated/prisma/client.js';
import type { Page } from '../common/pagination/keyset-cursor.js';
import { ListFollowsQuery } from './dto/list-follows.query.js';
import { toFollowUserResponse, type FollowUserPageResponse } from './follow-user.response.js';
import { FollowsService, type FollowState, type ListedUserForViewer } from './follows.service.js';

/**
 * フォローの窓口（docs/機能定義書/06_プロフィール・本棚・フォロー.md 7章）。すべてログインが要る。
 * フォローは PUT、解除は DELETE（どちらも何度送っても結果が同じ）。数を返すので、どちらも 200
 */
@ApiTags('follows')
@Controller('users/:username')
export class FollowsController {
  constructor(private readonly follows: FollowsService) {}

  /** F-64 フォローする */
  @Put('follow')
  follow(@CurrentUser() user: User, @Param('username') username: string): Promise<FollowState> {
    return this.follows.follow(user.id, username);
  }

  /** F-65 フォローを解除する */
  @Delete('follow')
  @HttpCode(HttpStatus.OK)
  unfollow(@CurrentUser() user: User, @Param('username') username: string): Promise<FollowState> {
    return this.follows.unfollow(user.id, username);
  }

  /** F-66 その人がフォローしている人（200） */
  @Get('following')
  async following(
    @CurrentUser() user: User,
    @Param('username') username: string,
    @Query() query: ListFollowsQuery,
  ): Promise<FollowUserPageResponse> {
    return present(await this.follows.following(user.id, username, query.cursor));
  }

  /** F-66 その人をフォローしている人（200） */
  @Get('followers')
  async followers(
    @CurrentUser() user: User,
    @Param('username') username: string,
    @Query() query: ListFollowsQuery,
  ): Promise<FollowUserPageResponse> {
    return present(await this.follows.followers(user.id, username, query.cursor));
  }
}

function present(page: Page<ListedUserForViewer>): FollowUserPageResponse {
  return { items: page.items.map(toFollowUserResponse), nextCursor: page.nextCursor };
}
