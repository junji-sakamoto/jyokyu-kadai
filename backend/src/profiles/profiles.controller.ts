import { Body, Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { User } from '../generated/prisma/client.js';
import { ShelfQuery } from '../reviews/dto/shelf.query.js';
import { ReviewPresenter } from '../reviews/review-presenter.js';
import type { ReviewPageResponse } from '../reviews/review.response.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';
import { toProfileResponse, type ProfileResponse } from './profile.response.js';
import { ProfilesService, type Profile } from './profiles.service.js';

/**
 * プロフィールと本棚の窓口（docs/機能定義書/06_プロフィール・本棚・フォロー.md 7章）。すべてログインが要る。
 * 編集は、パスに @ID を入れず、ログインしている人のプロフィールを変える（4.3）
 */
@ApiTags('profiles')
@Controller()
export class ProfilesController {
  constructor(
    private readonly profiles: ProfilesService,
    private readonly presenter: ReviewPresenter,
  ) {}

  /** F-61 プロフィール（200） */
  @Get('users/:username')
  async get(@CurrentUser() user: User, @Param('username') username: string): Promise<ProfileResponse> {
    return present(await this.profiles.get(user.id, username));
  }

  /** F-62 本棚（200）。タブを送らなければ「読書中」 */
  @Get('users/:username/reviews')
  async shelf(@CurrentUser() user: User, @Param('username') username: string, @Query() query: ShelfQuery): Promise<ReviewPageResponse> {
    return this.presenter.presentPage(await this.profiles.shelf(user.id, username, query.shelf ?? 'reading', query.cursor));
  }

  /** F-63 自分のプロフィールの編集（200） */
  @Patch('me/profile')
  async update(@CurrentUser() user: User, @Body() dto: UpdateProfileDto): Promise<ProfileResponse> {
    return present(await this.profiles.update(user.id, dto));
  }
}

function present({ user, facts }: Profile): ProfileResponse {
  return toProfileResponse(user, facts);
}
