/**
 * FollowsService の単体テスト（docs/テスト設計/02_サービス.md FS-01〜08）。
 * リポジトリをまね（vi.fn()）にして、分かれ道をすべて通す。
 */
import { AppException } from '../common/errors/app.exception.js';
import { decodeCursor, encodeCursor } from '../common/pagination/keyset-cursor.js';
import type { UsersRepository } from '../users/users.repository.js';
import type { FollowEntry, FollowsRepository } from './follows.repository.js';
import { FOLLOW_PAGE_SIZE, FollowsService } from './follows.service.js';

const ME = 1n;
const TARGET = { id: 2n, username: 'suzuki', displayName: '鈴木', bio: null };

async function codeOf(promise: Promise<unknown>) {
  const error = await promise.catch((e: unknown) => e);
  expect(error).toBeInstanceOf(AppException);
  return (error as AppException).code;
}

const entry = (id: bigint, followedAt = new Date('2026-12-08T00:00:00.000Z')): FollowEntry => ({
  user: { id, username: `u${id}`, displayName: `u${id}`, bio: null },
  followedAt,
});

describe('FollowsService', () => {
  let follows: {
    add: ReturnType<typeof vi.fn>;
    remove: ReturnType<typeof vi.fn>;
    countFollowers: ReturnType<typeof vi.fn>;
    findFollowing: ReturnType<typeof vi.fn>;
    findFollowers: ReturnType<typeof vi.fn>;
    relationsOf: ReturnType<typeof vi.fn>;
  };
  let users: { findByUsername: ReturnType<typeof vi.fn> };
  let service: FollowsService;

  beforeEach(() => {
    follows = {
      add: vi.fn().mockResolvedValue(true),
      remove: vi.fn().mockResolvedValue(undefined),
      countFollowers: vi.fn().mockResolvedValue(11),
      findFollowing: vi.fn().mockResolvedValue([]),
      findFollowers: vi.fn().mockResolvedValue([]),
      relationsOf: vi.fn().mockResolvedValue({ followedByMe: new Set(), followsMe: new Set() }),
    };
    users = { findByUsername: vi.fn().mockResolvedValue(TARGET) };
    service = new FollowsService(follows as unknown as FollowsRepository, users as unknown as UsersRepository);
  });

  describe('フォローと解除', () => {
    it('FS-01 ほかの人をフォローすると、following: true と相手のフォロワー数を返す', async () => {
      expect(await service.follow(ME, 'suzuki')).toEqual({ following: true, followerCount: 11 });
      expect(follows.add).toHaveBeenCalledWith(ME, TARGET.id);
      expect(follows.countFollowers).toHaveBeenCalledWith(TARGET.id);
    });

    it('FS-02 自分自身はフォローできない（SELF_ACTION）。何も書かない', async () => {
      users.findByUsername.mockResolvedValue({ ...TARGET, id: ME });
      expect(await codeOf(service.follow(ME, 'me'))).toBe('SELF_ACTION');
      expect(follows.add).not.toHaveBeenCalled();
    });

    it('FS-03 相手がいなければ NOT_FOUND。確かめたあとで消されていても NOT_FOUND', async () => {
      users.findByUsername.mockResolvedValueOnce(null);
      expect(await codeOf(service.follow(ME, 'nobody'))).toBe('NOT_FOUND');
      expect(follows.add).not.toHaveBeenCalled();
      follows.add.mockResolvedValueOnce(false);
      expect(await codeOf(service.follow(ME, 'suzuki'))).toBe('NOT_FOUND');
    });

    it('FS-04 解除すると、following: false と相手のフォロワー数を返す。相手がいなければ NOT_FOUND', async () => {
      expect(await service.unfollow(ME, 'suzuki')).toEqual({ following: false, followerCount: 11 });
      expect(follows.remove).toHaveBeenCalledWith(ME, TARGET.id);
      users.findByUsername.mockResolvedValueOnce(null);
      expect(await codeOf(service.unfollow(ME, 'nobody'))).toBe('NOT_FOUND');
    });
  });

  describe('一覧', () => {
    it('FS-05 初めは続きの印なしで、1件多く（21人）頼む。続きの印を読んで渡す', async () => {
      await service.following(ME, 'suzuki');
      expect(follows.findFollowing).toHaveBeenCalledWith(TARGET.id, null, FOLLOW_PAGE_SIZE + 1);
      const cursor = { createdAt: new Date('2026-12-02T00:00:00.123Z'), id: 55n };
      await service.followers(ME, 'suzuki', encodeCursor(cursor));
      expect(follows.findFollowers).toHaveBeenCalledWith(TARGET.id, cursor, FOLLOW_PAGE_SIZE + 1);
    });

    it('FS-06 21人返ってきたら20人だけ出し、20人目のフォローした日時と ID を続きの印にする。20人以下なら null', async () => {
      const rows = Array.from({ length: 21 }, (_, i) => entry(BigInt(100 - i), new Date(Date.UTC(2026, 11, 8, 0, 0, 0, 999 - i))));
      follows.findFollowers.mockResolvedValue(rows);
      const page = await service.followers(ME, 'suzuki');
      expect(page.items).toHaveLength(20);
      expect(decodeCursor(page.nextCursor ?? '')).toEqual({ createdAt: rows[19]?.followedAt, id: 81n });
      follows.findFollowers.mockResolvedValue(rows.slice(0, 20));
      expect((await service.followers(ME, 'suzuki')).nextCursor).toBeNull();
    });

    it('FS-07 出す人の ID でまとめて1回だけつながりを調べ、followedByMe と followsMe を付ける', async () => {
      follows.findFollowing.mockResolvedValue([entry(3n), entry(4n), entry(5n)]);
      follows.relationsOf.mockResolvedValue({ followedByMe: new Set([3n, 4n]), followsMe: new Set([4n]) });
      const page = await service.following(ME, 'suzuki');
      expect(follows.relationsOf).toHaveBeenCalledTimes(1);
      expect(follows.relationsOf).toHaveBeenCalledWith(ME, [3n, 4n, 5n]);
      expect(page.items.map(({ id, followedByMe, followsMe }) => [id, followedByMe, followsMe])).toEqual([
        [3n, true, false],
        [4n, true, true],
        [5n, false, false],
      ]);
    });

    it('FS-08 持ち主がいなければ NOT_FOUND。読めない続きの印は BAD_REQUEST で、データベースを読まない', async () => {
      users.findByUsername.mockResolvedValueOnce(null);
      expect(await codeOf(service.following(ME, 'nobody'))).toBe('NOT_FOUND');
      expect(await codeOf(service.followers(ME, 'suzuki', '!!!'))).toBe('BAD_REQUEST');
      expect(follows.findFollowing).not.toHaveBeenCalled();
      expect(follows.findFollowers).not.toHaveBeenCalled();
    });
  });
});
