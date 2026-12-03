/**
 * AuthService の単体テスト（docs/テスト設計/02_サービス.md AS-01〜19）。
 * リポジトリと TokenService をまね（vi.fn()）にして、分かれ道をすべて通す。
 */
import bcrypt from 'bcryptjs';
import { AppException } from '../common/errors/app.exception.js';
import { Prisma, type RefreshToken, type User } from '../generated/prisma/client.js';
import type { UsersRepository } from '../users/users.repository.js';
import { AuthService } from './auth.service.js';
import type { RefreshTokensRepository } from './refresh-tokens.repository.js';
import type { TokenService } from './token.service.js';

const user = (over: Partial<User> = {}): User => ({
  id: 1n,
  email: 'yamada@example.com',
  passwordHash: bcrypt.hashSync('password123', 4),
  username: 'Yamada',
  displayName: 'Yamada',
  bio: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...over,
});

const record = (over: Partial<RefreshToken> = {}): RefreshToken => ({
  id: 10n,
  userId: 1n,
  tokenHash: 'h',
  familyId: 'family-1',
  usedAt: null,
  expiresAt: new Date(Date.now() + 60_000),
  createdAt: new Date(),
  ...over,
});

const p2002 = (target: string) =>
  new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: '7.10.1', meta: { target } });

async function codeOf(promise: Promise<unknown>) {
  const error = await promise.catch((e: unknown) => e);
  expect(error).toBeInstanceOf(AppException);
  return error as AppException;
}

describe('AuthService', () => {
  let users: { findByEmail: ReturnType<typeof vi.fn>; findByUsername: ReturnType<typeof vi.fn>; create: ReturnType<typeof vi.fn> };
  let refreshTokens: {
    create: ReturnType<typeof vi.fn>;
    findByHash: ReturnType<typeof vi.fn>;
    markUsed: ReturnType<typeof vi.fn>;
    deleteFamily: ReturnType<typeof vi.fn>;
    deleteExpired: ReturnType<typeof vi.fn>;
  };
  let tokens: {
    signAccessToken: ReturnType<typeof vi.fn>;
    generateRefreshToken: ReturnType<typeof vi.fn>;
    hashRefreshToken: ReturnType<typeof vi.fn>;
  };
  let service: AuthService;

  beforeEach(() => {
    users = { findByEmail: vi.fn().mockResolvedValue(null), findByUsername: vi.fn().mockResolvedValue(null), create: vi.fn() };
    refreshTokens = {
      create: vi.fn().mockResolvedValue(undefined),
      findByHash: vi.fn(),
      markUsed: vi.fn().mockResolvedValue(true),
      deleteFamily: vi.fn().mockResolvedValue(undefined),
      deleteExpired: vi.fn().mockResolvedValue(undefined),
    };
    tokens = {
      signAccessToken: vi.fn().mockResolvedValue('access'),
      generateRefreshToken: vi.fn().mockReturnValue('refresh'),
      hashRefreshToken: vi.fn((t: string) => `hash(${t})`),
    };
    service = new AuthService(
      users as unknown as UsersRepository,
      refreshTokens as unknown as RefreshTokensRepository,
      tokens as unknown as TokenService,
    );
  });

  describe('register', () => {
    it('AS-01 メールを小文字にし、@ID の先頭の @ を取り、表示名を @ID と同じにして作る', async () => {
      users.create.mockImplementation(async (data: Partial<User>) => user(data));
      await service.register({ email: ' A@Example.com ', password: 'password123', username: '@Yamada' });
      expect(users.create).toHaveBeenCalledWith(
        expect.objectContaining({ email: 'a@example.com', username: 'Yamada', displayName: 'Yamada' }),
      );
    });

    it('AS-02 パスワードはハッシュにして保存し、そのままの文字は渡さない', async () => {
      users.create.mockImplementation(async (data: Partial<User>) => user(data));
      await service.register({ email: 'a@example.com', password: 'password123', username: 'a' });
      const saved = users.create.mock.calls[0]?.[0] as { passwordHash: string };
      expect(saved.passwordHash).toMatch(/^\$2[aby]\$/);
      expect(saved.passwordHash).not.toContain('password123');
      expect(await bcrypt.compare('password123', saved.passwordHash)).toBe(true);
    });

    it('AS-03 メールも @ID も使われていると、両方の項目のエラーを一度に返す', async () => {
      users.findByEmail.mockResolvedValue(user());
      users.findByUsername.mockResolvedValue(user());
      const error = await codeOf(service.register({ email: 'a@example.com', password: 'password123', username: 'a' }));
      expect(error.code).toBe('DUPLICATE');
      expect(error.errors).toEqual({
        email: ['このメールアドレスはすでに登録されています'],
        username: ['このユーザー名はすでに使われています'],
      });
      expect(users.create).not.toHaveBeenCalled();
    });

    it('AS-04 メールだけが使われていると、メールの項目だけのエラー', async () => {
      users.findByEmail.mockResolvedValue(user());
      const error = await codeOf(service.register({ email: 'a@example.com', password: 'password123', username: 'a' }));
      expect(Object.keys(error.errors ?? {})).toEqual(['email']);
    });

    it('AS-05 @ID だけが使われていると、@ID の項目だけのエラー', async () => {
      users.findByUsername.mockResolvedValue(user());
      const error = await codeOf(service.register({ email: 'a@example.com', password: 'password123', username: 'a' }));
      expect(Object.keys(error.errors ?? {})).toEqual(['username']);
    });

    it.each([
      ['users_email_key', 'email'],
      ['users_username_key', 'username'],
    ])('AS-06 調べたあとに同時の登録で重なった（%s）ときも DUPLICATE', async (target, field) => {
      users.create.mockRejectedValue(p2002(target));
      const error = await codeOf(service.register({ email: 'a@example.com', password: 'password123', username: 'a' }));
      expect(error.code).toBe('DUPLICATE');
      expect(Object.keys(error.errors ?? {})).toEqual([field]);
    });

    it('AS-07 作るときの、重なり以外のエラーは、そのまま投げる', async () => {
      const boom = new Error('つながらない');
      users.create.mockRejectedValue(boom);
      await expect(service.register({ email: 'a@example.com', password: 'password123', username: 'a' })).rejects.toBe(boom);
    });

    it('AS-08 登録できたら、新しい family でトークンを出す', async () => {
      users.create.mockImplementation(async (data: Partial<User>) => user(data));
      const result = await service.register({ email: 'a@example.com', password: 'password123', username: 'a' });
      expect(result.tokens).toEqual({ accessToken: 'access', refreshToken: 'refresh' });
      expect(refreshTokens.create).toHaveBeenCalledWith(
        expect.objectContaining({ userId: 1n, tokenHash: 'hash(refresh)', familyId: expect.stringMatching(/^[0-9a-f-]{36}$/) }),
      );
    });
  });

  describe('login', () => {
    it('AS-09 正しいメールとパスワードでログインできる。メールの大文字と小文字は区別しない', async () => {
      users.findByEmail.mockResolvedValue(user());
      const result = await service.login({ email: ' Yamada@Example.COM ', password: 'password123' });
      expect(users.findByEmail).toHaveBeenCalledWith('yamada@example.com');
      expect(result.user.id).toBe(1n);
      expect(result.tokens.accessToken).toBe('access');
    });

    it('AS-10 パスワードが違うと LOGIN_FAILED', async () => {
      users.findByEmail.mockResolvedValue(user());
      expect((await codeOf(service.login({ email: 'yamada@example.com', password: 'wrong-pass' }))).code).toBe('LOGIN_FAILED');
    });

    it('AS-11 ないメールでも、見本のハッシュと比べてから LOGIN_FAILED', async () => {
      const compare = vi.spyOn(bcrypt, 'compare');
      expect((await codeOf(service.login({ email: 'none@example.com', password: 'password123' }))).code).toBe('LOGIN_FAILED');
      expect(compare).toHaveBeenCalledTimes(1);
      compare.mockRestore();
    });

    it('AS-12 72バイトを超えるパスワードは、比べずに LOGIN_FAILED', async () => {
      users.findByEmail.mockResolvedValue(user());
      const compare = vi.spyOn(bcrypt, 'compare');
      expect((await codeOf(service.login({ email: 'yamada@example.com', password: 'a'.repeat(73) }))).code).toBe('LOGIN_FAILED');
      expect(compare).not.toHaveBeenCalled();
      compare.mockRestore();
    });

    it('AS-12 72バイトちょうどのパスワードは、比べる', async () => {
      users.findByEmail.mockResolvedValue(user({ passwordHash: bcrypt.hashSync('a'.repeat(72), 4) }));
      const result = await service.login({ email: 'yamada@example.com', password: 'a'.repeat(72) });
      expect(result.user.id).toBe(1n);
    });
  });

  describe('refresh', () => {
    it('AS-13 未使用のリフレッシュトークンで、使用済みにしてから、同じ family の新しいトークンを出す', async () => {
      refreshTokens.findByHash.mockResolvedValue(record());
      const result = await service.refresh('old');
      expect(refreshTokens.findByHash).toHaveBeenCalledWith('hash(old)');
      expect(refreshTokens.markUsed).toHaveBeenCalledWith(10n, expect.any(Date));
      expect(refreshTokens.create).toHaveBeenCalledWith(expect.objectContaining({ userId: 1n, familyId: 'family-1' }));
      expect(result).toEqual({ accessToken: 'access', refreshToken: 'refresh' });
    });

    it('AS-14 トークンがない・知らないトークンは TOKEN_INVALID', async () => {
      expect((await codeOf(service.refresh(undefined))).code).toBe('TOKEN_INVALID');
      refreshTokens.findByHash.mockResolvedValue(null);
      expect((await codeOf(service.refresh('unknown'))).code).toBe('TOKEN_INVALID');
    });

    it('AS-15 期限の切れたリフレッシュトークンは TOKEN_INVALID で、新しいものを出さない', async () => {
      refreshTokens.findByHash.mockResolvedValue(record({ expiresAt: new Date(Date.now() - 1) }));
      expect((await codeOf(service.refresh('old'))).code).toBe('TOKEN_INVALID');
      expect(refreshTokens.create).not.toHaveBeenCalled();
      expect(refreshTokens.markUsed).not.toHaveBeenCalled();
    });

    it('AS-16 使用済みのリフレッシュトークンが来たら、family ごと消して TOKEN_INVALID', async () => {
      refreshTokens.findByHash.mockResolvedValue(record({ usedAt: new Date() }));
      expect((await codeOf(service.refresh('old'))).code).toBe('TOKEN_INVALID');
      expect(refreshTokens.deleteFamily).toHaveBeenCalledWith('family-1');
      expect(refreshTokens.create).not.toHaveBeenCalled();
    });

    it('AS-17 同時に使われて使用済みにできなかったときも、family ごと消して TOKEN_INVALID', async () => {
      refreshTokens.findByHash.mockResolvedValue(record());
      refreshTokens.markUsed.mockResolvedValue(false);
      expect((await codeOf(service.refresh('old'))).code).toBe('TOKEN_INVALID');
      expect(refreshTokens.deleteFamily).toHaveBeenCalledWith('family-1');
      expect(refreshTokens.create).not.toHaveBeenCalled();
    });
  });

  describe('logout', () => {
    it('AS-18 ログアウトで、その family を消す', async () => {
      refreshTokens.findByHash.mockResolvedValue(record());
      await service.logout('old');
      expect(refreshTokens.deleteFamily).toHaveBeenCalledWith('family-1');
    });

    it('AS-19 トークンなし・知らないトークンでもログアウトできる（何もしない）', async () => {
      await expect(service.logout(undefined)).resolves.toBeUndefined();
      refreshTokens.findByHash.mockResolvedValue(null);
      await expect(service.logout('unknown')).resolves.toBeUndefined();
      expect(refreshTokens.deleteFamily).not.toHaveBeenCalled();
    });
  });

  describe('期限切れのトークンの片付け', () => {
    it('AS-20 トークンを出すとき（登録・ログイン・出し直し）、その人の期限切れの行を消す', async () => {
      users.create.mockImplementation(async (data: Partial<User>) => user(data));
      await service.register({ email: 'a@example.com', password: 'password123', username: 'a' });
      users.findByEmail.mockResolvedValue(user());
      await service.login({ email: 'yamada@example.com', password: 'password123' });
      refreshTokens.findByHash.mockResolvedValue(record());
      await service.refresh('old');
      expect(refreshTokens.deleteExpired).toHaveBeenCalledTimes(3);
      expect(refreshTokens.deleteExpired).toHaveBeenCalledWith(1n, expect.any(Date));
    });
  });
});
