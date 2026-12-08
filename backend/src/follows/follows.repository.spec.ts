/**
 * FollowsRepository のテスト（docs/テスト設計/01_リポジトリ.md FR-01〜08）。
 * 使い捨ての MySQL（Testcontainers）に実際に読み書きする。npm run test:e2e で流れる。
 */
import type { PrismaService } from '../prisma/prisma.service.js';
import { createTestPrisma, resetDatabase } from '../../test/support/database.js';
import { FollowsRepository } from './follows.repository.js';

describe('FollowsRepository', () => {
  let prisma: PrismaService;
  let repo: FollowsRepository;
  let alice: bigint;
  let bob: bigint;
  let carol: bigint;

  beforeAll(async () => {
    prisma = createTestPrisma();
    await prisma.$connect();
    repo = new FollowsRepository(prisma);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    const user = (name: string) =>
      prisma.user.create({ data: { email: `${name}@example.com`, passwordHash: 'x', username: name, displayName: name } });
    // 1人ずつ作る。表を空にした直後に users へ同時に足すと、まれにデッドロックになる（#82）
    alice = (await user('alice')).id;
    bob = (await user('bob')).id;
    carol = (await user('carol')).id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  const rows = () => prisma.follow.count();
  /** フォローした日時を決めて作る（並び順を確かめるため） */
  const followAt = (followerId: bigint, followeeId: bigint, at: Date) =>
    prisma.follow.create({ data: { followerId, followeeId, createdAt: at } });

  it('FR-01 フォローすると1行でき、true を返す。数とつながりに出る', async () => {
    expect(await repo.add(alice, bob)).toBe(true);
    expect(await rows()).toBe(1);
    expect(await repo.isFollowing(alice, bob)).toBe(true);
    expect(await repo.isFollowing(bob, alice)).toBe(false);
    expect(await repo.countsOf(alice)).toEqual({ followingCount: 1, followerCount: 0 });
    expect(await repo.countsOf(bob)).toEqual({ followingCount: 0, followerCount: 1 });
  });

  it('FR-02 同じ人を2回フォローしても1行のまま。同時に5つ届いても1行（何度送っても結果が同じ）', async () => {
    await repo.add(alice, bob);
    expect(await repo.add(alice, bob)).toBe(true);
    expect(await Promise.all(Array.from({ length: 5 }, () => repo.add(carol, bob)))).toEqual([true, true, true, true, true]);
    expect(await repo.countFollowers(bob)).toBe(2);
    expect(await rows()).toBe(2);
  });

  it('FR-03 相手がいないとき（確かめたあとで消された）は false で、行はできない', async () => {
    expect(await repo.add(alice, 999_999n)).toBe(false);
    expect(await rows()).toBe(0);
  });

  it('FR-04 解除すると行が消える。フォローしていなくても何もしない', async () => {
    await repo.add(alice, bob);
    await repo.remove(alice, bob);
    await repo.remove(alice, bob);
    await repo.remove(alice, carol);
    expect(await rows()).toBe(0);
  });

  it('FR-05 フォロー中・フォロワーの一覧は、フォローした日時の新しい順。同じ日時なら相手の ID の大きい順。表示名と自己紹介も読む', async () => {
    const same = new Date('2026-12-08T01:00:00.000Z');
    await prisma.user.update({ where: { id: bob }, data: { bio: '自己紹介' } });
    await followAt(alice, bob, new Date('2026-12-08T00:00:00.000Z'));
    await followAt(alice, carol, new Date('2026-12-08T02:00:00.000Z'));
    await followAt(bob, carol, same);
    const following = await repo.findFollowing(alice, null, 10);
    expect(following.map((e) => [e.user.id, e.followedAt.toISOString()])).toEqual([
      [carol, '2026-12-08T02:00:00.000Z'],
      [bob, '2026-12-08T00:00:00.000Z'],
    ]);
    expect(following[1]?.user).toEqual({ id: bob, username: 'bob', displayName: 'bob', bio: '自己紹介' });
    // carol のフォロワー：alice（02:00）と bob（01:00）
    expect((await repo.findFollowers(carol, null, 10)).map((e) => e.user.id)).toEqual([alice, bob]);
    expect(await repo.findFollowers(alice, null, 10)).toEqual([]);
  });

  it('FR-06 続きの印のあとから読むと、同じ日時の人がいても、重ならず漏れない', async () => {
    const dave = (
      await prisma.user.create({ data: { email: 'dave@example.com', passwordHash: 'x', username: 'dave', displayName: 'dave' } })
    ).id;
    const same = new Date('2026-12-08T00:00:00.000Z');
    // alice・bob・carol が同じ日時に dave をフォローする
    for (const id of [alice, bob, carol]) await followAt(id, dave, same);
    const first = await repo.findFollowers(dave, null, 2);
    const last = first.at(-1);
    const rest = await repo.findFollowers(dave, { createdAt: last?.followedAt ?? same, id: last?.user.id ?? 0n }, 2);
    const expected = [alice, bob, carol].sort((a, b) => (a < b ? 1 : -1));
    expect([...first, ...rest].map((e) => e.user.id)).toEqual(expected);
    // フォロー中の一覧も同じ考え方（相手の ID で比べる）
    for (const id of [alice, bob, carol]) await followAt(dave, id, same);
    const firstFollowing = await repo.findFollowing(dave, null, 2);
    const lastFollowing = firstFollowing.at(-1);
    const restFollowing = await repo.findFollowing(dave, { createdAt: same, id: lastFollowing?.user.id ?? 0n }, 2);
    expect([...firstFollowing, ...restFollowing].map((e) => e.user.id)).toEqual(expected);
  });

  it('FR-07 つながりは、渡した人の中で、自分がフォローしている人と、自分をフォローしている人', async () => {
    await repo.add(alice, bob);
    await repo.add(carol, alice);
    await repo.add(bob, carol);
    const relations = await repo.relationsOf(alice, [bob, carol]);
    expect([...relations.followedByMe]).toEqual([bob]);
    expect([...relations.followsMe]).toEqual([carol]);
    // 渡した人の外のつながりは入れない。空なら調べない
    expect([...(await repo.relationsOf(alice, [carol])).followedByMe]).toEqual([]);
    expect(await repo.relationsOf(alice, [])).toEqual({ followedByMe: new Set(), followsMe: new Set() });
  });

  it('FR-08 ユーザーを消すと、その人のフォローも、その人へのフォローも消える。表は照合順序 utf8mb4_0900_ai_ci', async () => {
    await repo.add(alice, bob);
    await repo.add(bob, carol);
    await repo.add(carol, alice);
    await prisma.user.delete({ where: { id: bob } });
    expect(await prisma.follow.findMany({ select: { followerId: true, followeeId: true } })).toEqual([
      { followerId: carol, followeeId: alice },
    ]);
    const tables = await prisma.$queryRaw<{ collation: string }[]>`
      SELECT TABLE_COLLATION AS collation FROM information_schema.TABLES
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'follows'`;
    expect(tables).toEqual([{ collation: 'utf8mb4_0900_ai_ci' }]);
  });
});
