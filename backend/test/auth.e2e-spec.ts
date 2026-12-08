/**
 * 新規登録とログインの窓口テスト（docs/テスト設計/03_窓口.md AC-01〜20）。
 * 根拠：docs/機能定義書/01_新規登録とログイン.md、docs/画面設計.md 13章
 */
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request, { type Response } from 'supertest';
import type { App } from 'supertest/types.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp, TEST_ORIGIN } from './support/create-test-app.js';
import { createTestPrisma, resetDatabase } from './support/database.js';

const valid = { email: 'yamada@example.com', password: 'password123', username: 'yamada_taro' };

/** 返事の Set-Cookie から、名前ごとの Cookie の文字を取り出す */
function cookiesOf(res: Response): Record<string, string> {
  const raw = res.headers['set-cookie'] as unknown as string[] | undefined;
  return Object.fromEntries((raw ?? []).map((c) => [c.split('=')[0] ?? '', c]));
}
/** Cookie の文字から「名前=値」だけを取り出す（次の頼みに付けるため） */
const pair = (cookie: string | undefined) => (cookie ?? '').split(';')[0] ?? '';

describe('新規登録とログイン (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  const post = (path: string) => request(app.getHttpServer()).post(path).set('Origin', TEST_ORIGIN);
  const register = (body: object = valid) => post('/api/auth/register').send(body);
  const login = (body: object) => post('/api/auth/login').send(body);

  beforeAll(async () => {
    app = await createTestApp();
    prisma = createTestPrisma();
    await prisma.$connect();
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await app.close();
  });

  describe('新規登録', () => {
    it('AC-01 新規登録すると 201 でユーザー（本人なのでメールアドレスも。#88）を返し、2つの Cookie を付ける。表示名は @ID と同じ', async () => {
      const res = await register().expect(201);
      expect(res.body).toEqual({
        id: expect.stringMatching(/^\d+$/),
        username: 'yamada_taro',
        displayName: 'yamada_taro',
        email: 'yamada@example.com',
      });
      expect(Object.keys(cookiesOf(res)).sort()).toEqual(['access_token', 'refresh_token']);
    });

    it('AC-02 Cookie は HttpOnly、SameSite=Strict で、置き場所（Path）が決まっている', async () => {
      const cookies = cookiesOf(await register().expect(201));
      expect(cookies.access_token).toMatch(/Path=\/api;/);
      expect(cookies.refresh_token).toMatch(/Path=\/api\/auth;/);
      for (const cookie of Object.values(cookies)) {
        expect(cookie).toMatch(/HttpOnly/);
        expect(cookie).toMatch(/SameSite=Strict/);
        expect(cookie).not.toMatch(/Secure/);
      }
    });

    it.each([
      ['7文字', 'pass123', 400],
      ['8文字', 'pass1234', 201],
      ['72文字', 'a'.repeat(72), 201],
      ['73文字', 'a'.repeat(73), 400],
    ])('AC-04 パスワードの長さの境目：%s は %i', async (_label, password, status) => {
      const res = await register({ ...valid, password }).expect(status);
      if (status === 400) expect(res.body.errors.password).toEqual(['パスワードは8文字以上、72文字以内で入力してください']);
    });

    it.each(['パスワード12345', 'pass word1'])('AC-05 全角や空白を含むパスワード（%s）は断る', async (password) => {
      const res = await register({ ...valid, password }).expect(400);
      expect(res.body.errors.password).toEqual(['パスワードには半角の英数字と記号だけが使えます']);
    });

    it('AC-06 @ID は20文字まで通り、21文字は断る', async () => {
      await register({ ...valid, username: 'a'.repeat(20) }).expect(201);
      const res = await register({ ...valid, email: 'b@example.com', username: 'b'.repeat(21) }).expect(400);
      expect(res.body.errors.username).toEqual(['ユーザー名は20文字以内で入力してください']);
    });

    it('AC-06 @ID に使えない文字は断る。空なら「入力してください」', async () => {
      expect((await register({ ...valid, username: 'やまだ' }).expect(400)).body.errors.username).toEqual([
        'ユーザー名には半角英数字と _ だけが使えます',
      ]);
      expect((await register({ ...valid, username: '' }).expect(400)).body.errors.username).toEqual(['ユーザー名を入力してください']);
    });

    it('AC-06 先頭の @ は取って保存する', async () => {
      const res = await register({ ...valid, username: '@Yamada' }).expect(201);
      expect(res.body.username).toBe('Yamada');
    });

    it('AC-07 メールアドレスの形でないものは断る。空なら「入力してください」', async () => {
      expect((await register({ ...valid, email: 'abc' }).expect(400)).body.errors.email).toEqual([
        'メールアドレスの形式が正しくありません',
      ]);
      expect((await register({ ...valid, email: '' }).expect(400)).body.errors.email).toEqual(['メールアドレスを入力してください']);
    });

    it('AC-07 いくつかの項目に問題があると、すべての項目のエラーを一度に返す', async () => {
      const res = await register({ email: 'abc', password: 'x', username: '' }).expect(400);
      expect(Object.keys(res.body.errors).sort()).toEqual(['email', 'password', 'username']);
    });

    it('AC-08 大文字と小文字だけが違うメール・@ID では登録できない（409、両方の項目のエラー）', async () => {
      await register({ ...valid, username: 'Yamada' }).expect(201);
      const res = await register({ ...valid, email: 'YAMADA@example.com', username: 'yamada' }).expect(409);
      expect(res.body).toMatchObject({
        code: 'DUPLICATE',
        errors: { email: ['このメールアドレスはすでに登録されています'], username: ['このユーザー名はすでに使われています'] },
      });
    });

    it('AC-19 データベースのパスワードは、入力した文字のままではなくハッシュ', async () => {
      await register().expect(201);
      const user = await prisma.user.findUniqueOrThrow({ where: { email: valid.email } });
      expect(user.passwordHash).not.toBe(valid.password);
      expect(user.passwordHash).toMatch(/^\$2[aby]\$10\$/);
    });
  });

  describe('ログインとログイン中のユーザー', () => {
    beforeEach(async () => {
      await register().expect(201);
    });

    it('AC-09 ログインできる（200）。メールの大文字と小文字は区別しない', async () => {
      const res = await login({ email: 'YAMADA@Example.com', password: valid.password }).expect(200);
      // 返すメールアドレスは、登録したときの小文字の形（#88）
      expect(res.body).toMatchObject({ username: 'yamada_taro', email: 'yamada@example.com' });
      expect(Object.keys(cookiesOf(res)).sort()).toEqual(['access_token', 'refresh_token']);
    });

    it('AC-10 パスワード違いと、ないメールで、同じ文言の 401（LOGIN_FAILED）', async () => {
      const wrong = await login({ email: valid.email, password: 'wrong-pass' }).expect(401);
      const none = await login({ email: 'none@example.com', password: valid.password }).expect(401);
      expect(wrong.body).toMatchObject({ code: 'LOGIN_FAILED', detail: 'メールアドレスまたはパスワードが違います' });
      expect(none.body.detail).toBe(wrong.body.detail);
    });

    it('AC-10 空のメール・パスワードでのログインは 400（入力してください）', async () => {
      const res = await login({ email: '', password: '' }).expect(400);
      expect(res.body.errors.email).toEqual(['メールアドレスとパスワードを入力してください']);
    });

    it('AC-11 ログインしていると /api/auth/me でユーザー（メールアドレスも）が分かる。していないと 401（AUTH_REQUIRED）', async () => {
      const access = pair(cookiesOf(await login({ email: valid.email, password: valid.password })).access_token);
      const me = await request(app.getHttpServer()).get('/api/auth/me').set('Cookie', access).expect(200);
      expect(me.body).toEqual({ id: expect.any(String), username: 'yamada_taro', displayName: 'yamada_taro', email: 'yamada@example.com' });
      const anon = await request(app.getHttpServer()).get('/api/auth/me').expect(401);
      expect(anon.body.code).toBe('AUTH_REQUIRED');
    });

    it('AC-12 正しくないアクセストークンは 401（TOKEN_INVALID）', async () => {
      const res = await request(app.getHttpServer()).get('/api/auth/me').set('Cookie', 'access_token=broken').expect(401);
      expect(res.body.code).toBe('TOKEN_INVALID');
    });

    it('AC-21 2つの Cookie の期限は、どちらもリフレッシュトークンと同じ7日（#34）', async () => {
      const cookies = cookiesOf(await login({ email: valid.email, password: valid.password }));
      expect(cookies.access_token).toMatch(/Max-Age=604800;/);
      expect(cookies.refresh_token).toMatch(/Max-Age=604800;/);
    });

    it('AC-22 中身の期限（15分）を過ぎたアクセストークンは、ログインしていない（AUTH_REQUIRED）ではなく期限切れ（TOKEN_INVALID）になる（#34）', async () => {
      const me = await prisma.user.findUniqueOrThrow({ where: { email: valid.email } });
      // 同じ鍵で、期限を過ぎたトークンを作る（15分待つ代わり）
      const expired = await new JwtService().signAsync(
        { sub: me.id.toString(), exp: Math.floor(Date.now() / 1000) - 1 },
        { secret: process.env.JWT_SECRET, algorithm: 'HS256' },
      );
      const res = await request(app.getHttpServer()).get('/api/auth/me').set('Cookie', `access_token=${expired}`).expect(401);
      expect(res.body.code).toBe('TOKEN_INVALID');
    });

    it('AC-19 返事に password や hash の項目が入らない', async () => {
      const res = await login({ email: valid.email, password: valid.password });
      expect(JSON.stringify(res.body)).not.toMatch(/password|hash/i);
    });

    it('AC-20 消されたユーザーのアクセストークンは使えない（401、TOKEN_INVALID）', async () => {
      const access = pair(cookiesOf(await login({ email: valid.email, password: valid.password })).access_token);
      await prisma.user.deleteMany();
      const res = await request(app.getHttpServer()).get('/api/auth/me').set('Cookie', access).expect(401);
      expect(res.body.code).toBe('TOKEN_INVALID');
    });
  });

  describe('トークンの出し直しとログアウト', () => {
    let refresh: string;

    beforeEach(async () => {
      refresh = pair(cookiesOf(await register()).refresh_token);
    });

    it('AC-13 出し直すと 204 で新しい2つの Cookie。新しいアクセストークンで me が使える', async () => {
      const res = await post('/api/auth/refresh').set('Cookie', refresh).expect(204);
      const cookies = cookiesOf(res);
      expect(pair(cookies.refresh_token)).not.toBe(refresh);
      await request(app.getHttpServer()).get('/api/auth/me').set('Cookie', pair(cookies.access_token)).expect(200);
    });

    it('AC-14 一度使ったリフレッシュトークンをもう一度使うと 401。そのあとは新しいほうも使えない', async () => {
      const first = await post('/api/auth/refresh').set('Cookie', refresh).expect(204);
      const newer = pair(cookiesOf(first).refresh_token);
      const reuse = await post('/api/auth/refresh').set('Cookie', refresh).expect(401);
      expect(reuse.body.code).toBe('TOKEN_INVALID');
      // 失敗したときは、Cookie を消す
      expect(cookiesOf(reuse).refresh_token).toMatch(/refresh_token=;/);
      await post('/api/auth/refresh').set('Cookie', newer).expect(401);
    });

    it('AC-15 ログアウトすると 204 で Cookie を消し、そのリフレッシュトークンでは出し直せない', async () => {
      const res = await post('/api/auth/logout').set('Cookie', refresh).expect(204);
      expect(cookiesOf(res).access_token).toMatch(/access_token=;/);
      expect(cookiesOf(res).refresh_token).toMatch(/refresh_token=;/);
      await post('/api/auth/refresh').set('Cookie', refresh).expect(401);
    });

    it('AC-16 リフレッシュトークンがなくてもログアウトできる（204）', async () => {
      await post('/api/auth/logout').expect(204);
    });

    it('AC-13 リフレッシュトークンなしの出し直しは 401（TOKEN_INVALID）', async () => {
      expect((await post('/api/auth/refresh').expect(401)).body.code).toBe('TOKEN_INVALID');
    });
  });

  describe('ログインなしで使える窓口と、送り元', () => {
    it('AC-17 登録・ログイン・出し直し・ログアウト・/health はログインなしで呼べる。me は 401', async () => {
      // 401 以外が返れば、ログインのガードを通っている
      expect((await register()).status).toBe(201);
      expect((await login({ email: valid.email, password: valid.password })).status).toBe(200);
      expect((await post('/api/auth/refresh')).body.code).toBe('TOKEN_INVALID'); // ガードではなく、出し直しの判断で 401
      expect((await post('/api/auth/logout')).status).toBe(204);
      expect((await request(app.getHttpServer()).get('/health')).status).toBe(200);
      expect((await request(app.getHttpServer()).get('/api/auth/me')).body.code).toBe('AUTH_REQUIRED');
    });

    it('AC-18 送り元（Origin）のないログインは 403（ORIGIN_NOT_ALLOWED）', async () => {
      const res = await request(app.getHttpServer()).post('/api/auth/login').send({ email: 'a', password: 'b' }).expect(403);
      expect(res.body.code).toBe('ORIGIN_NOT_ALLOWED');
    });
  });
});

describe('Cookie の Secure (e2e)', () => {
  it('AC-03 COOKIE_SECURE=true のときだけ Secure が付く', async () => {
    process.env.COOKIE_SECURE = 'true';
    const app = await createTestApp();
    const prisma = createTestPrisma();
    try {
      await resetDatabase(prisma);
      const res = await request(app.getHttpServer())
        .post('/api/auth/register')
        .set('Origin', TEST_ORIGIN)
        .send({ email: 'secure@example.com', password: 'password123', username: 'secure' })
        .expect(201);
      for (const cookie of Object.values(cookiesOf(res))) expect(cookie).toMatch(/; Secure/);
    } finally {
      delete process.env.COOKIE_SECURE;
      await prisma.$disconnect();
      await app.close();
    }
  });
});
