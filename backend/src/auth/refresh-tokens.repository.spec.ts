/**
 * RefreshTokensRepository のテスト（docs/テスト設計/01_リポジトリ.md RT-01〜07）。
 * 使い捨ての MySQL（Testcontainers）に実際に読み書きする。npm run test:e2e で流れる。
 */
import { isUniqueViolation } from '../common/errors/prisma-errors.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { UsersRepository } from '../users/users.repository.js';
import { createTestPrisma, resetDatabase } from '../../test/support/database.js';
import { RefreshTokensRepository } from './refresh-tokens.repository.js';

const hash = (c: string) => c.repeat(64).slice(0, 64);
const FAMILY_A = '00000000-0000-4000-8000-00000000000a';
const FAMILY_B = '00000000-0000-4000-8000-00000000000b';

describe('RefreshTokensRepository', () => {
  let prisma: PrismaService;
  let repo: RefreshTokensRepository;
  let userId: bigint;
  const expiresAt = new Date(Date.now() + 60_000);

  beforeAll(async () => {
    prisma = createTestPrisma();
    await prisma.$connect();
    repo = new RefreshTokensRepository(prisma);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    const user = await new UsersRepository(prisma).create({
      email: 'a@example.com',
      passwordHash: 'x',
      username: 'a',
      displayName: 'a',
    });
    userId = user.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('RT-01 トークンのハッシュを保存し、ハッシュでさがせる', async () => {
    await repo.create({ userId, tokenHash: hash('a'), familyId: FAMILY_A, expiresAt });
    const found = await repo.findByHash(hash('a'));
    expect(found).toMatchObject({ userId, familyId: FAMILY_A, usedAt: null });
  });

  it('RT-02 未使用のトークンを「使用済み」にできる', async () => {
    const token = await repo.create({ userId, tokenHash: hash('a'), familyId: FAMILY_A, expiresAt });
    expect(await repo.markUsed(token.id, new Date())).toBe(true);
    expect((await repo.findByHash(hash('a')))?.usedAt).toBeInstanceOf(Date);
  });

  it('RT-03 使用済みのトークンは、もう一度「使用済み」にできない', async () => {
    const token = await repo.create({ userId, tokenHash: hash('a'), familyId: FAMILY_A, expiresAt });
    await repo.markUsed(token.id, new Date());
    expect(await repo.markUsed(token.id, new Date())).toBe(false);
  });

  it('RT-04 同じトークンを同時に2回「使用済み」にしても、成功するのは1回だけ', async () => {
    const token = await repo.create({ userId, tokenHash: hash('a'), familyId: FAMILY_A, expiresAt });
    const results = await Promise.all([repo.markUsed(token.id, new Date()), repo.markUsed(token.id, new Date())]);
    expect(results.filter(Boolean)).toHaveLength(1);
  });

  it('RT-05 family ごと消すと、その family だけが消え、ほかの family は残る', async () => {
    await repo.create({ userId, tokenHash: hash('a'), familyId: FAMILY_A, expiresAt });
    await repo.create({ userId, tokenHash: hash('b'), familyId: FAMILY_A, expiresAt });
    await repo.create({ userId, tokenHash: hash('c'), familyId: FAMILY_B, expiresAt });
    await repo.deleteFamily(FAMILY_A);
    expect(await repo.findByHash(hash('a'))).toBeNull();
    expect(await repo.findByHash(hash('b'))).toBeNull();
    expect(await repo.findByHash(hash('c'))).not.toBeNull();
  });

  it('RT-06 ユーザーを消すと、そのトークンも消える', async () => {
    await repo.create({ userId, tokenHash: hash('a'), familyId: FAMILY_A, expiresAt });
    await prisma.user.delete({ where: { id: userId } });
    expect(await repo.findByHash(hash('a'))).toBeNull();
  });

  it('RT-07 同じハッシュは2つ保存できない', async () => {
    await repo.create({ userId, tokenHash: hash('a'), familyId: FAMILY_A, expiresAt });
    const error = await repo.create({ userId, tokenHash: hash('a'), familyId: FAMILY_B, expiresAt }).catch((e: unknown) => e);
    expect(isUniqueViolation(error)).toBe(true);
  });

  it('RT-08 期限切れの行だけを消す。期限内の行（使用済みも）と、ほかの人の行は残す（#38）', async () => {
    const past = new Date(Date.now() - 1000);
    const other = await new UsersRepository(prisma).create({ email: 'b@example.com', passwordHash: 'x', username: 'b', displayName: 'b' });
    await repo.create({ userId, tokenHash: hash('a'), familyId: FAMILY_A, expiresAt: past });
    const used = await repo.create({ userId, tokenHash: hash('b'), familyId: FAMILY_A, expiresAt });
    await repo.markUsed(used.id, new Date());
    await repo.create({ userId: other.id, tokenHash: hash('c'), familyId: FAMILY_B, expiresAt: past });
    await repo.deleteExpired(userId, new Date());
    expect(await repo.findByHash(hash('a'))).toBeNull();
    expect(await repo.findByHash(hash('b'))).not.toBeNull();
    expect(await repo.findByHash(hash('c'))).not.toBeNull();
  });
});
