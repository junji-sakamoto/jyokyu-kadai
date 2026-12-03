/**
 * TokenService の単体テスト（docs/テスト設計/02_サービス.md TS-01〜05）。本物の JwtService を使う。
 */
import type { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { ACCESS_TOKEN_TTL_SECONDS, TokenService } from './token.service.js';

const SECRET = 'a'.repeat(32);
const configWith = (secret: string) => ({ getOrThrow: () => secret }) as unknown as ConfigService;

describe('TokenService', () => {
  const jwt = new JwtService();
  const service = new TokenService(jwt, configWith(SECRET));

  afterEach(() => {
    vi.useRealTimers();
  });

  it('TS-01 アクセストークンは、ユーザーの ID を sub に入れ、15分で切れる', async () => {
    const token = await service.signAccessToken(42n);
    const payload = jwt.decode<{ sub: string; iat: number; exp: number }>(token);
    expect(payload.sub).toBe('42');
    expect(payload.exp - payload.iat).toBe(ACCESS_TOKEN_TTL_SECONDS);
  });

  it('TS-02 正しいアクセストークンを読むと、ユーザーの ID が分かる', async () => {
    expect(await service.verifyAccessToken(await service.signAccessToken(42n))).toBe(42n);
  });

  it('TS-03 期限切れのアクセストークンは読めない', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-03T00:00:00Z'));
    const token = await service.signAccessToken(42n);
    vi.setSystemTime(new Date(Date.now() + (ACCESS_TOKEN_TTL_SECONDS + 1) * 1000));
    expect(await service.verifyAccessToken(token)).toBeNull();
  });

  it('TS-03 ほかの鍵で署名したトークン、形がおかしいトークン、sub が数でないトークンは読めない', async () => {
    const other = new TokenService(jwt, configWith('b'.repeat(32)));
    expect(await service.verifyAccessToken(await other.signAccessToken(42n))).toBeNull();
    expect(await service.verifyAccessToken('not-a-jwt')).toBeNull();
    const weird = await jwt.signAsync({ sub: 'abc' }, { secret: SECRET, algorithm: 'HS256' });
    expect(await service.verifyAccessToken(weird)).toBeNull();
    const noSub = await jwt.signAsync({}, { secret: SECRET, algorithm: 'HS256' });
    expect(await service.verifyAccessToken(noSub)).toBeNull();
  });

  it('TS-04 リフレッシュトークンは毎回ちがい、保存するハッシュは SHA-256（16進数64文字）', () => {
    const a = service.generateRefreshToken();
    const b = service.generateRefreshToken();
    expect(a).not.toBe(b);
    expect(a.length).toBeGreaterThanOrEqual(43);
    expect(service.hashRefreshToken(a)).toMatch(/^[0-9a-f]{64}$/);
    expect(service.hashRefreshToken(a)).toBe(service.hashRefreshToken(a));
  });

  it('TS-05 JWT の鍵が32バイトより短いと起動しない。32バイトちょうどなら起動する', () => {
    expect(() => new TokenService(jwt, configWith('a'.repeat(31)))).toThrow(/32バイト以上/);
    expect(() => new TokenService(jwt, configWith('a'.repeat(32)))).not.toThrow();
  });
});
