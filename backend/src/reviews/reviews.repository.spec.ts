/**
 * ReviewsRepository のテスト（docs/テスト設計/01_リポジトリ.md RR-01〜11）。
 * 使い捨ての MySQL（Testcontainers）に実際に読み書きする。npm run test:e2e で流れる。
 */
import type { PrismaService } from '../prisma/prisma.service.js';
import { createTestPrisma, resetDatabase } from '../../test/support/database.js';
import { ReviewsRepository, type ReviewContent } from './reviews.repository.js';

const content = (over: Partial<ReviewContent> = {}): ReviewContent => ({
  bookTitle: '星の王子さま',
  author: null,
  rating: 4,
  status: 'READING',
  body: '感想',
  finishedAt: null,
  ...over,
});

describe('ReviewsRepository', () => {
  let prisma: PrismaService;
  let repo: ReviewsRepository;
  let userId: bigint;

  beforeAll(async () => {
    prisma = createTestPrisma();
    await prisma.$connect();
    repo = new ReviewsRepository(prisma);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    const user = await prisma.user.create({
      data: { email: 'yamada@example.com', passwordHash: 'x', username: 'yamada', displayName: '山田' },
    });
    userId = user.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  /** 投稿した日時を決めて、n 件作る（古いものから） */
  async function seed(times: Date[]) {
    const created = [];
    for (const at of times) created.push(await repo.create(userId, content(), at));
    return created;
  }

  it('RR-01 作ると ID が振られ、書いた人が一緒に読める。数は0から始まる', async () => {
    const review = await repo.create(userId, content({ author: '著者' }), new Date('2026-12-03T00:00:00.123Z'));
    expect(review.id).toBeTypeOf('bigint');
    expect(review.user).toEqual({ id: userId, username: 'yamada', displayName: '山田' });
    expect(review.createdAt.toISOString()).toBe('2026-12-03T00:00:00.123Z');
    expect([review.helpfulCount, review.replyCount, review.editedAt]).toEqual([0, 0, null]);
    expect((await repo.findById(review.id))?.author).toBe('著者');
  });

  it('RR-02 一覧は投稿した日時の新しい順。同じ日時なら ID の大きい順', async () => {
    const same = new Date('2026-12-03T00:00:00.000Z');
    const [a, b, c] = await seed([new Date('2026-12-02T00:00:00.000Z'), same, same]);
    const page = await repo.findPage(null, 10, userId);
    expect(page.map((r) => r.id)).toEqual([c?.id, b?.id, a?.id]);
  });

  it('RR-03 続きの印のあとから読むと、同じ日時の2件でも、重ならず漏れない', async () => {
    const same = new Date('2026-12-03T00:00:00.000Z');
    const rows = await seed([new Date('2026-12-01T00:00:00.000Z'), same, same, same, new Date('2026-12-04T00:00:00.000Z')]);
    const first = await repo.findPage(null, 2, userId);
    const last = first.at(-1);
    if (!last) throw new Error('1ページ目が空');
    const second = await repo.findPage({ createdAt: last.createdAt, id: last.id }, 10, userId);
    const ids = [...first, ...second].map((r) => r.id);
    expect(ids).toEqual([...rows].reverse().map((r) => r.id));
  });

  it('RR-04 直すと、ステータスと読了の日時と edited_at が一度に変わる。ないレビューなら null', async () => {
    const [review] = await seed([new Date()]);
    const at = new Date('2026-12-04T01:02:03.456Z');
    const updated = await repo.update(review?.id ?? 0n, { status: 'FINISHED', finishedAt: at, editedAt: at });
    expect([updated?.status, updated?.finishedAt?.toISOString(), updated?.editedAt?.toISOString()]).toEqual([
      'FINISHED',
      at.toISOString(),
      at.toISOString(),
    ]);
    expect(await repo.update(999n, { editedAt: at })).toBeNull();
  });

  it('RR-11 写真のキーを変えると、置きかえた前のキーを返す。同時に2回変えても、前のキーは重ならず消え残らない。ないなら null（#79）', async () => {
    const at = new Date('2026-12-06T01:00:00.000Z');
    const review = await repo.create(userId, content({ imageKey: 'k0' }), at);
    const first = await repo.updateWithPhoto(review.id, { editedAt: at, imageKey: 'k1' });
    expect([first?.review.imageKey, first?.previousImageKey]).toEqual(['k1', 'k0']);

    // 同時に2回差しかえる：どちらかが k1 を置きかえ、もう一方はその新しいキーを置きかえる
    const [a, b] = await Promise.all([
      repo.updateWithPhoto(review.id, { editedAt: at, imageKey: 'a' }),
      repo.updateWithPhoto(review.id, { editedAt: at, imageKey: 'b' }),
    ]);
    const last = (await repo.findById(review.id))?.imageKey;
    // 置きかえられたキー（消す写真）と今のキーを合わせると、k1・a・b がちょうど1回ずつ
    const keys = [a?.previousImageKey, b?.previousImageKey, last];
    expect(keys).toHaveLength(3);
    expect(keys).toEqual(expect.arrayContaining(['k1', 'a', 'b']));

    expect(await repo.updateWithPhoto(999n, { editedAt: at, imageKey: null })).toBeNull();
  });

  it('RR-09 ステータスは、今のステータスが合うときだけ変わる。合わなければ何も変えずに今のものを返す。ないなら null（#57）', async () => {
    const [review] = await seed([new Date()]);
    const id = review?.id ?? 0n;
    const first = new Date('2026-12-04T01:00:00.000Z');
    const second = new Date('2026-12-04T01:00:01.000Z');
    const changed = await repo.changeStatusFrom(id, 'READING', { status: 'FINISHED', finishedAt: first, editedAt: first });
    expect([changed?.status, changed?.finishedAt?.toISOString()]).toEqual(['FINISHED', first.toISOString()]);
    // 同じ頼みの2回目（もう読了になっている）は、読了の日時を変えない
    const again = await repo.changeStatusFrom(id, 'READING', { status: 'FINISHED', finishedAt: second, editedAt: second });
    expect([again?.status, again?.finishedAt?.toISOString(), again?.editedAt?.toISOString()]).toEqual([
      'FINISHED',
      first.toISOString(),
      first.toISOString(),
    ]);
    expect(await repo.changeStatusFrom(999n, 'READING', { status: 'FINISHED', finishedAt: first, editedAt: first })).toBeNull();
  });

  it('RR-05 書いた人のときだけ消せる', async () => {
    const [review] = await seed([new Date()]);
    const id = review?.id ?? 0n;
    expect(await repo.deleteOwn(id, userId + 1n)).toBe(false);
    expect(await repo.findById(id)).not.toBeNull();
    expect(await repo.deleteOwn(id, userId)).toBe(true);
    expect(await repo.findById(id)).toBeNull();
  });

  it.each([0, 6])('RR-06 星評価 %i は、データベースの CHECK 制約が止める', async (rating) => {
    await expect(repo.create(userId, content({ rating }), new Date())).rejects.toThrow();
  });

  it('RR-07 ステータスと読了の日時が合わないと、データベースの CHECK 制約が止める', async () => {
    await expect(repo.create(userId, content({ status: 'FINISHED', finishedAt: null }), new Date())).rejects.toThrow();
    await expect(repo.create(userId, content({ status: 'READING', finishedAt: new Date() }), new Date())).rejects.toThrow();
    const [review] = await seed([new Date()]);
    await expect(repo.update(review?.id ?? 0n, { status: 'FINISHED', editedAt: new Date() })).rejects.toThrow();
  });

  it('RR-08 ユーザーを消すと、そのレビューも消える。表は照合順序 utf8mb4_0900_ai_ci', async () => {
    const [review] = await seed([new Date()]);
    await prisma.user.delete({ where: { id: userId } });
    expect(await repo.findById(review?.id ?? 0n)).toBeNull();
    const rows = await prisma.$queryRaw<{ collation: string }[]>`
      SELECT TABLE_COLLATION AS collation FROM information_schema.TABLES
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'reviews'`;
    expect(rows).toEqual([{ collation: 'utf8mb4_0900_ai_ci' }]);
  });

  it('RR-10 一覧と詳細に、見ている人が「参考になった」を付けたか（helpfulByMe）が付く（#59）', async () => {
    const [older, newer] = await seed([new Date('2026-12-02T00:00:00.000Z'), new Date('2026-12-03T00:00:00.000Z')]);
    const bob = await prisma.user.create({ data: { email: 'bob@example.com', passwordHash: 'x', username: 'bob', displayName: 'ボブ' } });
    await prisma.helpful.create({ data: { userId: bob.id, reviewId: older?.id ?? 0n } });
    const flags = async (viewer: bigint) => (await repo.findPage(null, 10, viewer)).map((r) => [r.id, r.helpfulByMe]);
    expect(await flags(bob.id)).toEqual([
      [newer?.id, false],
      [older?.id, true],
    ]);
    expect(await flags(userId)).toEqual([
      [newer?.id, false],
      [older?.id, false],
    ]);
    expect((await repo.findForViewer(older?.id ?? 0n, bob.id))?.helpfulByMe).toBe(true);
    expect((await repo.findForViewer(older?.id ?? 0n, userId))?.helpfulByMe).toBe(false);
    expect(await repo.findForViewer(999n, bob.id)).toBeNull();
    // 返す形に helpfuls の行そのものは残さない
    expect(await repo.findForViewer(older?.id ?? 0n, bob.id)).not.toHaveProperty('helpfuls');
  });
});
