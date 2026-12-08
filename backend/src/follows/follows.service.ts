import { Injectable } from '@nestjs/common';
import { AppException } from '../common/errors/app.exception.js';
import type { User } from '../generated/prisma/client.js';
import { decodeCursor, toPage, type Page, type KeysetCursor } from '../common/pagination/keyset-cursor.js';
import { UsersRepository } from '../users/users.repository.js';
import { FollowsRepository, type FollowEntry, type ListedUser } from './follows.repository.js';

/** 一覧に一度に出す人数（機能定義書 06 4.5） */
export const FOLLOW_PAGE_SIZE = 20;

/** フォローした・解除したあとの状態（機能定義書 06 7章） */
export interface FollowState {
  following: boolean;
  followerCount: number;
}

/** 一覧の1人と、見ている人とのつながり */
export interface ListedUserForViewer extends ListedUser {
  followedByMe: boolean;
  followsMe: boolean;
}

/** フォローとフォローの一覧（docs/機能定義書/06_プロフィール・本棚・フォロー.md 4.4、4.5） */
@Injectable()
export class FollowsService {
  constructor(
    private readonly follows: FollowsRepository,
    private readonly users: UsersRepository,
  ) {}

  /**
   * F-64 フォローする。相手がいなければ NOT_FOUND。自分自身は SELF_ACTION（データベースでは止められないので、ここで止める）。
   * すでにフォローしていても、今の状態を返す（4.4）
   */
  async follow(viewerId: bigint, username: string): Promise<FollowState> {
    const target = await this.findUser(username);
    if (target.id === viewerId) throw new AppException('SELF_ACTION');
    if (!(await this.follows.add(viewerId, target.id))) throw new AppException('NOT_FOUND');
    return { following: true, followerCount: await this.follows.countFollowers(target.id) };
  }

  /** F-65 フォローを解除する。フォローしていなくても、今の状態を返す（4.4） */
  async unfollow(viewerId: bigint, username: string): Promise<FollowState> {
    const target = await this.findUser(username);
    await this.follows.remove(viewerId, target.id);
    return { following: false, followerCount: await this.follows.countFollowers(target.id) };
  }

  /** F-66 その人がフォローしている人 */
  following(viewerId: bigint, username: string, cursorText?: string): Promise<Page<ListedUserForViewer>> {
    return this.list(viewerId, username, cursorText, (userId, cursor, limit) => this.follows.findFollowing(userId, cursor, limit));
  }

  /** F-66 その人をフォローしている人 */
  followers(viewerId: bigint, username: string, cursorText?: string): Promise<Page<ListedUserForViewer>> {
    return this.list(viewerId, username, cursorText, (userId, cursor, limit) => this.follows.findFollowers(userId, cursor, limit));
  }

  /** @ID でユーザーをさがす。大文字と小文字は区別しない（データベースの照合順序）。いなければ NOT_FOUND */
  private async findUser(username: string): Promise<User> {
    const user = await this.users.findByUsername(username);
    if (!user) throw new AppException('NOT_FOUND');
    return user;
  }

  /**
   * 一覧を1件多く読み、20人と続きの印にして、見ている人とのつながりを付ける。
   * 持ち主がいなければ NOT_FOUND。つながりは、出す20人の ID でまとめて調べる（4.5）
   */
  private async list(
    viewerId: bigint,
    username: string,
    cursorText: string | undefined,
    find: (userId: bigint, cursor: KeysetCursor | null, limit: number) => Promise<FollowEntry[]>,
  ): Promise<Page<ListedUserForViewer>> {
    const owner = await this.findUser(username);
    const cursor = cursorText === undefined ? null : decodeCursor(cursorText);
    const rows = await find(owner.id, cursor, FOLLOW_PAGE_SIZE + 1);
    const page = toPage(rows, FOLLOW_PAGE_SIZE, (last) => ({ createdAt: last.followedAt, id: last.user.id }));
    const relations = await this.follows.relationsOf(
      viewerId,
      page.items.map((entry) => entry.user.id),
    );
    return {
      items: page.items.map(({ user }) => ({
        ...user,
        followedByMe: relations.followedByMe.has(user.id),
        followsMe: relations.followsMe.has(user.id),
      })),
      nextCursor: page.nextCursor,
    };
  }
}
