/**
 * UsersRepository のテスト（docs/テスト設計/01_リポジトリ.md UR-01〜08）。
 * 使い捨ての MySQL（Testcontainers）に実際に読み書きする。npm run test:e2e で流れる。
 */
import { duplicatedFields, isUniqueViolation } from '../common/errors/prisma-errors.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { createTestPrisma, resetDatabase } from '../../test/support/database.js';
import { UsersRepository } from './users.repository.js';

const input = (over: Partial<{ email: string; username: string }> = {}) => ({
  email: 'yamada@example.com',
  passwordHash: '$2b$10$abcdefghijklmnopqrstuuabcdefghijklmnopqrstuvwxyz0123',
  username: 'Yamada',
  displayName: 'Yamada',
  ...over,
});

describe('UsersRepository', () => {
  let prisma: PrismaService;
  let repo: UsersRepository;

  beforeAll(async () => {
    prisma = createTestPrisma();
    await prisma.$connect();
    repo = new UsersRepository(prisma);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('UR-01 ユーザーを作ると、ID が振られ、作った日時が入る', async () => {
    const user = await repo.create(input());
    expect(user.id).toBeTypeOf('bigint');
    expect(user.createdAt).toBeInstanceOf(Date);
    expect(user.bio).toBeNull();
  });

  it('UR-02 メールアドレスでさがせる。大文字と小文字が違ってもさがせる', async () => {
    const user = await repo.create(input({ email: 'a@example.com' }));
    expect((await repo.findByEmail('A@Example.com'))?.id).toBe(user.id);
  });

  it('UR-03 @ID でさがせる。大文字と小文字が違ってもさがせる', async () => {
    const user = await repo.create(input({ username: 'Yamada' }));
    expect((await repo.findByUsername('yamada'))?.id).toBe(user.id);
    expect((await repo.findById(user.id))?.username).toBe('Yamada');
  });

  it('UR-04 大文字と小文字だけが違う @ID は、データベースが重なりとして止め、項目が username と分かる', async () => {
    await repo.create(input({ username: 'Yamada' }));
    const error = await repo.create(input({ email: 'other@example.com', username: 'yamada' })).catch((e: unknown) => e);
    expect(isUniqueViolation(error)).toBe(true);
    if (isUniqueViolation(error)) expect(duplicatedFields(error, ['email', 'username'])).toEqual(['username']);
  });

  it('UR-05 大文字と小文字だけが違うメールアドレスも、重なりとして止め、項目が email と分かる', async () => {
    await repo.create(input({ email: 'a@example.com' }));
    const error = await repo.create(input({ email: 'A@EXAMPLE.COM', username: 'other' })).catch((e: unknown) => e);
    expect(isUniqueViolation(error)).toBe(true);
    if (isUniqueViolation(error)) expect(duplicatedFields(error, ['email', 'username'])).toEqual(['email']);
  });

  it('UR-06 ない ID・メール・@ID でさがすと、見つからない', async () => {
    expect(await repo.findById(999n)).toBeNull();
    expect(await repo.findByEmail('none@example.com')).toBeNull();
    expect(await repo.findByUsername('none')).toBeNull();
  });

  it('UR-07 表は照合順序 utf8mb4_0900_ai_ci で作られている', async () => {
    const rows = await prisma.$queryRaw<{ name: string; collation: string }[]>`
      SELECT TABLE_NAME AS name, TABLE_COLLATION AS collation FROM information_schema.TABLES
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('users', 'refresh_tokens') ORDER BY TABLE_NAME`;
    expect(rows).toEqual([
      { name: 'refresh_tokens', collation: 'utf8mb4_0900_ai_ci' },
      { name: 'users', collation: 'utf8mb4_0900_ai_ci' },
    ]);
  });

  it('UR-08 プロフィールを変えると、表示名と自己紹介が変わり、updated_at が新しくなる（#86）', async () => {
    const created = await repo.create(input());
    // 日時はミリ秒まで残るので、少し待ってから変えると、updated_at が大きくなる
    await new Promise((resolve) => setTimeout(resolve, 5));
    const updated = await repo.updateProfile(created.id, { displayName: '山田太郎', bio: '1行目\n2行目 📚' });
    expect([updated.displayName, updated.bio]).toEqual(['山田太郎', '1行目\n2行目 📚']);
    expect(updated.updatedAt.getTime()).toBeGreaterThan(created.updatedAt.getTime());
    expect((await repo.updateProfile(created.id, { displayName: '山田', bio: null })).bio).toBeNull();
  });
});
