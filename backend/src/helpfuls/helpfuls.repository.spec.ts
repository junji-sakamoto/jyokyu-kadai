/**
 * HelpfulsRepository のテスト（docs/テスト設計/01_リポジトリ.md HR-01〜06）。
 * 使い捨ての MySQL（Testcontainers）に実際に読み書きする。npm run test:e2e で流れる。
 */
import type { PrismaService } from '../prisma/prisma.service.js';
import { createTestPrisma, resetDatabase } from '../../test/support/database.js';
import { HelpfulsRepository } from './helpfuls.repository.js';

describe('HelpfulsRepository', () => {
  let prisma: PrismaService;
  let repo: HelpfulsRepository;
  let alice: bigint;
  let bob: bigint;
  let carol: bigint;
  let reviewId: bigint;

  beforeAll(async () => {
    prisma = createTestPrisma();
    await prisma.$connect();
    repo = new HelpfulsRepository(prisma);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    const user = (name: string) =>
      prisma.user.create({ data: { email: `${name}@example.com`, passwordHash: 'x', username: name, displayName: name } });
    // 1人ずつ作る。表を空にした直後に users へ同時に足すと、まれにデッドロックになる（#82）
    alice = (await user('alice')).id;
    bob = (await user('bob')).id;
    carol = (await user('carol')).id;
    const review = await prisma.review.create({ data: { userId: alice, bookTitle: '本', rating: 4, body: '感想' } });
    reviewId = review.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  const countInDb = async () => (await prisma.review.findUniqueOrThrow({ where: { id: reviewId } })).helpfulCount;
  const rowsInDb = () => prisma.helpful.count({ where: { reviewId } });

  it('HR-01 付けると1行でき、数が1増えて、新しい数を返す。2人なら2', async () => {
    expect(await repo.add(bob, reviewId)).toBe(1);
    expect(await repo.add(carol, reviewId)).toBe(2);
    expect([await rowsInDb(), await countInDb()]).toEqual([2, 2]);
  });

  it('HR-02 同じ人が2回付けても、行も数も1つのまま（何度送っても結果が同じ）', async () => {
    await repo.add(bob, reviewId);
    expect(await repo.add(bob, reviewId)).toBe(1);
    expect([await rowsInDb(), await countInDb()]).toEqual([1, 1]);
  });

  it('HR-03 同じ人の「付ける」が同時に5つ届いても、数は1つしか増えない', async () => {
    await Promise.all(Array.from({ length: 5 }, () => repo.add(bob, reviewId)));
    expect([await rowsInDb(), await countInDb()]).toEqual([1, 1]);
  });

  it('HR-04 取り消すと行が消え、数が1減る。付けていなければ何もせず、0 より少なくならない', async () => {
    await repo.add(bob, reviewId);
    expect(await repo.remove(bob, reviewId)).toBe(0);
    expect(await repo.remove(bob, reviewId)).toBe(0);
    expect(await repo.remove(carol, reviewId)).toBe(0);
    expect([await rowsInDb(), await countInDb()]).toEqual([0, 0]);
  });

  it('HR-05 付ける・取り消すが同時に何度届いても、行の数と helpful_count がそろう', async () => {
    const ops = Array.from({ length: 10 }, (_, i) => (i % 2 === 0 ? repo.add(bob, reviewId) : repo.remove(bob, reviewId)));
    await Promise.all([...ops, repo.add(carol, reviewId)]);
    expect(await countInDb()).toBe(await rowsInDb());
  });

  it('HR-06 ないレビューには付けられず、取り消しても null。レビューを消すと、参考になったも消える（CASCADE）', async () => {
    expect(await repo.add(bob, 999n)).toBeNull();
    expect(await repo.remove(bob, 999n)).toBeNull();
    await repo.add(bob, reviewId);
    await prisma.review.delete({ where: { id: reviewId } });
    expect(await rowsInDb()).toBe(0);
  });
});
