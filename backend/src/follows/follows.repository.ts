import { Injectable } from '@nestjs/common';
import type { User } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { KeysetCursor } from '../common/pagination/keyset-cursor.js';

/** 一覧に出すユーザーの項目（機能定義書 06 7章） */
const LISTED_USER = { select: { id: true, username: true, displayName: true, bio: true } } as const;

export type ListedUser = Pick<User, 'id' | 'username' | 'displayName' | 'bio'>;

/** フォロー中・フォロワーの一覧の1行：相手のユーザーと、フォローした日時 */
export interface FollowEntry {
  user: ListedUser;
  followedAt: Date;
}

/** 見ている人と、一覧の人たちとのつながり（機能定義書 06 4.5） */
export interface Relations {
  /** 見ている人がフォローしている人の ID */
  followedByMe: Set<bigint>;
  /** 見ている人をフォローしている人の ID */
  followsMe: Set<bigint>;
}

/**
 * follows の読み書き（docs/データ設計.md 2.6）。
 * 自分自身をフォローしないことの確かめは、サービスで行う（MySQL の CHECK 制約にできないため）
 */
@Injectable()
export class FollowsRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * フォローする。すでにフォローしていたら何もしない（何度送っても結果が同じ。機能定義書 06 4.4）。
   * 相手がもういない（確かめたあとで消された）ときは false
   */
  async add(followerId: bigint, followeeId: bigint): Promise<boolean> {
    // skipDuplicates：MySQL の INSERT IGNORE。主キーの重なりは0件になる。
    // INSERT IGNORE は外部キーの誤り（相手が消された）も0件にするので、0件のときはフォローがあるかを読み直す
    const { count } = await this.prisma.follow.createMany({ data: [{ followerId, followeeId }], skipDuplicates: true });
    return count > 0 || this.isFollowing(followerId, followeeId);
  }

  /** フォローを解除する。フォローしていなければ何もしない */
  async remove(followerId: bigint, followeeId: bigint): Promise<void> {
    await this.prisma.follow.deleteMany({ where: { followerId, followeeId } });
  }

  async isFollowing(followerId: bigint, followeeId: bigint): Promise<boolean> {
    return (await this.prisma.follow.count({ where: { followerId, followeeId } })) > 0;
  }

  /** フォロー数とフォロワー数（機能定義書 06 4.1。開いたときに数える） */
  async countsOf(userId: bigint): Promise<{ followingCount: number; followerCount: number }> {
    const [followingCount, followerCount] = await Promise.all([this.countFollowing(userId), this.countFollowers(userId)]);
    return { followingCount, followerCount };
  }

  private countFollowing(userId: bigint): Promise<number> {
    return this.prisma.follow.count({ where: { followerId: userId } });
  }

  countFollowers(userId: bigint): Promise<number> {
    return this.prisma.follow.count({ where: { followeeId: userId } });
  }

  /**
   * その人がフォローしている人（機能定義書 06 4.5）。フォローした日時の新しい順（同じなら相手の ID の大きい順）に limit 人まで。
   * 続きの印は、フォローした日時と相手の ID の組
   */
  async findFollowing(userId: bigint, cursor: KeysetCursor | null, limit: number): Promise<FollowEntry[]> {
    const rows = await this.prisma.follow.findMany({
      where: { followerId: userId, ...(cursor ? olderThan('followeeId', cursor) : {}) },
      orderBy: [{ createdAt: 'desc' }, { followeeId: 'desc' }],
      take: limit,
      include: { followee: LISTED_USER },
    });
    return rows.map((row) => ({ user: row.followee, followedAt: row.createdAt }));
  }

  /** その人をフォローしている人。並び順と続きの印は findFollowing と同じ */
  async findFollowers(userId: bigint, cursor: KeysetCursor | null, limit: number): Promise<FollowEntry[]> {
    const rows = await this.prisma.follow.findMany({
      where: { followeeId: userId, ...(cursor ? olderThan('followerId', cursor) : {}) },
      orderBy: [{ createdAt: 'desc' }, { followerId: 'desc' }],
      take: limit,
      include: { follower: LISTED_USER },
    });
    return rows.map((row) => ({ user: row.follower, followedAt: row.createdAt }));
  }

  /**
   * 見ている人と、一覧の人たちとのつながり。一覧の人の ID でまとめて1回ずつ調べる（N+1 を避ける。機能定義書 06 4.5）
   */
  async relationsOf(viewerId: bigint, userIds: bigint[]): Promise<Relations> {
    if (userIds.length === 0) return { followedByMe: new Set(), followsMe: new Set() };
    const [mine, theirs] = await Promise.all([
      this.prisma.follow.findMany({ where: { followerId: viewerId, followeeId: { in: userIds } }, select: { followeeId: true } }),
      this.prisma.follow.findMany({ where: { followeeId: viewerId, followerId: { in: userIds } }, select: { followerId: true } }),
    ]);
    return {
      followedByMe: new Set(mine.map((row) => row.followeeId)),
      followsMe: new Set(theirs.map((row) => row.followerId)),
    };
  }
}

/** キーセット方式の条件：続きの印の1行より古いもの（フォローした日時、同じなら相手の ID で比べる） */
function olderThan(otherColumn: 'followeeId' | 'followerId', cursor: KeysetCursor) {
  return { OR: [{ createdAt: { lt: cursor.createdAt } }, { createdAt: cursor.createdAt, [otherColumn]: { lt: cursor.id } }] };
}
