/**
 * RepliesRepository のテスト（docs/テスト設計/01_リポジトリ.md CR-01〜06）。
 * 使い捨ての MySQL（Testcontainers）に実際に読み書きする。npm run test:e2e で流れる。
 */
import type { PrismaService } from '../prisma/prisma.service.js';
import { createTestPrisma, resetDatabase } from '../../test/support/database.js';
import { RepliesRepository } from './replies.repository.js';

describe('RepliesRepository', () => {
  let prisma: PrismaService;
  let repo: RepliesRepository;
  let alice: bigint;
  let bob: bigint;
  let reviewId: bigint;

  beforeAll(async () => {
    prisma = createTestPrisma();
    await prisma.$connect();
    repo = new RepliesRepository(prisma);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    const user = (name: string) =>
      prisma.user.create({ data: { email: `${name}@example.com`, passwordHash: 'x', username: name, displayName: name } });
    // 1人ずつ作る。表を空にした直後に users へ同時に足すと、まれにデッドロックになる（#82）
    alice = (await user('alice')).id;
    bob = (await user('bob')).id;
    reviewId = (await prisma.review.create({ data: { userId: alice, bookTitle: '本', rating: 4, body: '感想' } })).id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  const replyCount = async () => (await prisma.review.findUniqueOrThrow({ where: { id: reviewId } })).replyCount;

  /** 返信した日時を決めて作る（古いものから） */
  async function seed(times: Date[]) {
    const rows = [];
    for (const createdAt of times) rows.push(await prisma.reply.create({ data: { reviewId, userId: bob, body: '返信', createdAt } }));
    return rows;
  }

  it('CR-01 返信すると、返信した人と一緒に返り、返信数が1増える。途中の改行と絵文字も残る', async () => {
    const created = await repo.create(reviewId, bob, '1行目\n2行目 📚');
    expect(created?.reply).toMatchObject({ reviewId, userId: bob, body: '1行目\n2行目 📚', user: { username: 'bob' } });
    expect(created?.replyCount).toBe(1);
    expect(await replyCount()).toBe(1);
  });

  it('CR-02 ないレビューへの返信は null で、何も残らない', async () => {
    expect(await repo.create(999n, bob, '返信')).toBeNull();
    expect(await prisma.reply.count()).toBe(0);
  });

  it('CR-03 同時に10件返信しても、返信数は10になる', async () => {
    await Promise.all(Array.from({ length: 10 }, (_, i) => repo.create(reviewId, i % 2 ? alice : bob, `返信${i}`)));
    expect(await replyCount()).toBe(10);
  });

  it('CR-04 一覧は古い順。同じ日時なら ID の小さい順。続きの印のあとから読むと、重ならず漏れない', async () => {
    const same = new Date('2026-12-03T00:00:00.000Z');
    const rows = await seed([new Date('2026-12-01T00:00:00.000Z'), same, same, same, new Date('2026-12-04T00:00:00.000Z')]);
    const first = await repo.findPage(reviewId, null, 2);
    const last = first.at(-1);
    if (!last) throw new Error('1ページ目が空');
    const second = await repo.findPage(reviewId, { createdAt: last.createdAt, id: last.id }, 10);
    expect([...first, ...second].map((r) => r.id)).toEqual(rows.map((r) => r.id));
    expect(first[0]?.user.username).toBe('bob');
  });

  it('CR-05 自分の返信なら消して、返信数を1減らす。他人の返信・ない返信は null で、何も変わらない', async () => {
    const created = await repo.create(reviewId, bob, '返信');
    const id = created?.reply.id ?? 0n;
    expect(await repo.deleteOwn(id, alice)).toBeNull();
    expect(await repo.deleteOwn(999n, bob)).toBeNull();
    expect(await replyCount()).toBe(1);
    expect(await repo.deleteOwn(id, bob)).toBe(0);
    expect(await prisma.reply.count()).toBe(0);
  });

  it('CR-06 同じ返信を消す頼みが同時に2つ届いても、返信数は1つだけ減る。レビューを消すと返信も消える（CASCADE）', async () => {
    await repo.create(reviewId, alice, '残す');
    const id = (await repo.create(reviewId, bob, '消す'))?.reply.id ?? 0n;
    const results = await Promise.all([repo.deleteOwn(id, bob), repo.deleteOwn(id, bob)]);
    expect(results.filter((r) => r !== null)).toEqual([1]);
    expect(await replyCount()).toBe(1);
    await prisma.review.delete({ where: { id: reviewId } });
    expect(await prisma.reply.count()).toBe(0);
  });
});
