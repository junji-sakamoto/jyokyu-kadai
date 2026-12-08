import { Injectable } from '@nestjs/common';
import { AppException } from '../common/errors/app.exception.js';
import { FollowsRepository } from '../follows/follows.repository.js';
import type { User } from '../generated/prisma/client.js';
import type { Shelf } from '../reviews/dto/shelf.query.js';
import { ReviewsRepository } from '../reviews/reviews.repository.js';
import { ReviewsService, type ReviewPage } from '../reviews/reviews.service.js';
import { UsersRepository } from '../users/users.repository.js';
import type { UpdateProfileDto } from './dto/update-profile.dto.js';
import type { ProfileFacts } from './profile.response.js';

/** プロフィールと、そこに出す数・つながり */
export interface Profile {
  user: User;
  facts: ProfileFacts;
}

/** プロフィールと本棚（docs/機能定義書/06_プロフィール・本棚・フォロー.md 4.1〜4.3） */
@Injectable()
export class ProfilesService {
  constructor(
    private readonly users: UsersRepository,
    private readonly follows: FollowsRepository,
    private readonly reviewsRepository: ReviewsRepository,
    private readonly reviews: ReviewsService,
  ) {}

  /** F-61 プロフィールを見る。@ID の大文字と小文字は区別しない。いなければ NOT_FOUND */
  async get(viewerId: bigint, username: string): Promise<Profile> {
    return this.profileOf(viewerId, await this.findUser(username));
  }

  /** F-62 本棚を見る。持ち主がいなければ NOT_FOUND */
  async shelf(viewerId: bigint, username: string, shelf: Shelf, cursorText?: string): Promise<ReviewPage> {
    const owner = await this.findUser(username);
    return this.reviews.shelf(viewerId, owner.id, shelf, cursorText);
  }

  /** F-63 自分のプロフィールを編集する。自己紹介を送らなければ、なくす（4.3） */
  async update(userId: bigint, input: UpdateProfileDto): Promise<Profile> {
    const user = await this.users.updateProfile(userId, { displayName: input.displayName, bio: input.bio ?? null });
    return this.profileOf(userId, user);
  }

  private async findUser(username: string): Promise<User> {
    const user = await this.users.findByUsername(username);
    if (!user) throw new AppException('NOT_FOUND');
    return user;
  }

  /**
   * 数は開いたときに数える（4.1）。自分のプロフィールなら、followedByMe と followsMe は false（7章。自分はフォローできない）
   */
  private async profileOf(viewerId: bigint, user: User): Promise<Profile> {
    const [counts, shelves, relations] = await Promise.all([
      this.follows.countsOf(user.id),
      this.reviewsRepository.countShelves(user.id),
      this.follows.relationsOf(viewerId, user.id === viewerId ? [] : [user.id]),
    ]);
    return {
      user,
      facts: {
        ...counts,
        ...shelves,
        followedByMe: relations.followedByMe.has(user.id),
        followsMe: relations.followsMe.has(user.id),
      },
    };
  }
}
