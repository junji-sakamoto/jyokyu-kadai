/**
 * 参考になったと返信の窓口テスト（docs/テスト設計/03_窓口.md AH-01〜07、AC-01〜09）。
 * 根拠：docs/機能定義書/03_参考になった.md、04_返信.md、docs/受け入れ条件.md 3章、docs/画面設計.md 13章
 */
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp, TEST_ORIGIN } from './support/create-test-app.js';
import { createTestPrisma, resetDatabase } from './support/database.js';

describe('参考になったと返信 (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  /** ログインした3人の Cookie（access_token=…）。レビューを書くのは alice */
  let alice: string;
  let bob: string;
  let carol: string;
  /** alice のレビューの ID */
  let reviewId: string;

  const server = () => app.getHttpServer();
  const as = (cookie: string) => ({
    get: (path: string) => request(server()).get(path).set('Cookie', cookie),
    put: (path: string) => request(server()).put(path).set('Origin', TEST_ORIGIN).set('Cookie', cookie),
    post: (path: string, body: object) => request(server()).post(path).set('Origin', TEST_ORIGIN).set('Cookie', cookie).send(body),
    delete: (path: string) => request(server()).delete(path).set('Origin', TEST_ORIGIN).set('Cookie', cookie),
  });
  const helpful = (id = reviewId) => `/api/reviews/${id}/helpful`;
  const replies = (id = reviewId) => `/api/reviews/${id}/replies`;

  async function signUp(username: string): Promise<string> {
    const res = await request(server())
      .post('/api/auth/register')
      .set('Origin', TEST_ORIGIN)
      .send({ email: `${username}@example.com`, password: 'password123', username })
      .expect(201);
    const cookies = res.headers['set-cookie'] as unknown as string[];
    return (cookies.find((c) => c.startsWith('access_token=')) ?? '').split(';')[0] ?? '';
  }

  async function postReview(cookie: string): Promise<string> {
    const res = await request(server())
      .post('/api/reviews')
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', cookie)
      .field('bookTitle', '星の王子さま')
      .field('status', 'READING')
      .field('rating', '4')
      .field('body', '感想')
      .expect(201);
    return (res.body as { id: string }).id;
  }

  /** 返信して、作った返信の ID を返す */
  async function reply(cookie: string, body = '私も読み返してみます'): Promise<string> {
    return ((await as(cookie).post(replies(), { body }).expect(201)).body as { reply: { id: string } }).reply.id;
  }

  /** 詳細の数（参考になった、返信）と、自分が付けたか */
  async function countsSeenBy(cookie: string) {
    const body = (await as(cookie).get(`/api/reviews/${reviewId}`).expect(200)).body as {
      helpfulCount: number;
      helpfulByMe: boolean;
      replyCount: number;
    };
    return { helpfulCount: body.helpfulCount, helpfulByMe: body.helpfulByMe, replyCount: body.replyCount };
  }

  beforeAll(async () => {
    app = await createTestApp();
    prisma = createTestPrisma();
    await prisma.$connect();
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    // 1人ずつ登録する。表を空にした直後に users へ同時に足すと、まれにデッドロックになる（#82）
    alice = await signUp('alice');
    bob = await signUp('bob');
    carol = await signUp('carol');
    reviewId = await postReview(alice);
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await app.close();
  });

  describe('参考になった', () => {
    it('AH-01 付けると 200 で、新しい数と helpfulByMe: true。書いた人が読み直しても数は1', async () => {
      const res = await as(bob).put(helpful()).expect(200);
      expect(res.body).toEqual({ helpfulCount: 1, helpfulByMe: true });
      expect(await countsSeenBy(alice)).toMatchObject({ helpfulCount: 1, helpfulByMe: false });
      expect(await countsSeenBy(bob)).toMatchObject({ helpfulCount: 1, helpfulByMe: true });
    });

    it('AH-02 取り消すと 200 で、新しい数と helpfulByMe: false。付けていなくても同じ', async () => {
      await as(bob).put(helpful()).expect(200);
      expect((await as(bob).delete(helpful()).expect(200)).body).toEqual({ helpfulCount: 0, helpfulByMe: false });
      expect((await as(bob).delete(helpful()).expect(200)).body).toEqual({ helpfulCount: 0, helpfulByMe: false });
    });

    it('AH-03 同じ人が素早く何度も送っても、数は1より増えず、0 より減らない', async () => {
      await Promise.all(Array.from({ length: 6 }, () => as(bob).put(helpful())));
      expect((await countsSeenBy(bob)).helpfulCount).toBe(1);
      await Promise.all(Array.from({ length: 6 }, () => as(bob).delete(helpful())));
      expect((await countsSeenBy(bob)).helpfulCount).toBe(0);
    });

    it('AH-04 自分のレビューには付けられない（400 SELF_ACTION）。数は変わらない', async () => {
      const res = await as(alice).put(helpful()).expect(400);
      expect(res.body.code).toBe('SELF_ACTION');
      expect((await countsSeenBy(alice)).helpfulCount).toBe(0);
    });

    it('AH-05 2人が付けると2。それぞれの一覧と詳細で、自分が付けたかが正しく出る', async () => {
      await as(bob).put(helpful()).expect(200);
      expect((await as(carol).put(helpful()).expect(200)).body).toEqual({ helpfulCount: 2, helpfulByMe: true });
      await as(bob).delete(helpful()).expect(200);
      const listed = async (cookie: string) =>
        ((await as(cookie).get('/api/reviews').expect(200)).body as { items: { helpfulCount: number; helpfulByMe: boolean }[] }).items[0];
      expect(await listed(bob)).toMatchObject({ helpfulCount: 1, helpfulByMe: false });
      expect(await listed(carol)).toMatchObject({ helpfulCount: 1, helpfulByMe: true });
      expect(await countsSeenBy(carol)).toMatchObject({ helpfulCount: 1, helpfulByMe: true });
    });

    it('AH-06 ないレビュー、読めない ID は 404', async () => {
      for (const res of [await as(bob).put(helpful('999')), await as(bob).delete(helpful('999')), await as(bob).put(helpful('abc'))]) {
        expect([res.status, res.body.code]).toEqual([404, 'NOT_FOUND']);
      }
    });

    it('AH-07 ログインしていないと 401。送り元（Origin）のない書きこみは 403', async () => {
      expect((await request(server()).put(helpful()).set('Origin', TEST_ORIGIN)).status).toBe(401);
      expect((await request(server()).delete(helpful()).set('Origin', TEST_ORIGIN)).status).toBe(401);
      const noOrigin = await request(server()).put(helpful()).set('Cookie', bob);
      expect([noOrigin.status, noOrigin.body.code]).toEqual([403, 'ORIGIN_NOT_ALLOWED']);
    });
  });

  describe('返信', () => {
    it('AC-01 返信すると 201 で、作った返信と新しい返信数を返す。前後の空白は取り除き、途中の改行は残す', async () => {
      const res = await as(bob).post(replies(), { body: '  1行目\n2行目\n  ' }).expect(201);
      expect(res.body).toEqual({
        reply: {
          id: expect.stringMatching(/^\d+$/) as unknown,
          reviewId,
          user: { id: expect.stringMatching(/^\d+$/) as unknown, username: 'bob', displayName: 'bob' },
          body: '1行目\n2行目',
          createdAt: expect.stringMatching(/Z$/) as unknown,
        },
        replyCount: 1,
      });
      expect((await countsSeenBy(alice)).replyCount).toBe(1);
    });

    it.each([
      ['空', '', '返信を入力してください'],
      ['空白と改行だけ', ' \n ', '返信を入力してください'],
      ['281文字', 'あ'.repeat(281), '280文字以内にしてください（今は281文字）'],
      ['文字でない', 123, '返信を入力してください'],
    ])('AC-02 %s の返信は 400 で、理由を返す。何も残らない', async (_label, body, message) => {
      const res = await as(bob).post(replies(), { body }).expect(400);
      expect([res.body.code, res.body.errors]).toEqual(['VALIDATION_FAILED', { body: [message] }]);
      expect((await countsSeenBy(alice)).replyCount).toBe(0);
    });

    it('AC-03 280文字ちょうど（絵文字も1文字）は返信できる', async () => {
      await as(bob)
        .post(replies(), { body: 'あ'.repeat(280) })
        .expect(201);
      await as(bob)
        .post(replies(), { body: '📚'.repeat(280) })
        .expect(201);
    });

    it('AC-04 一覧は古い順に20件ずつ。続きの印で次を読むと、重ならず漏れない', async () => {
      for (let i = 1; i <= 21; i++) await reply(i % 2 ? bob : alice, `返信${i}`);
      const first = (await as(carol).get(replies()).expect(200)).body as { items: { body: string }[]; nextCursor: string };
      expect(first.items).toHaveLength(20);
      expect(first.items[0]?.body).toBe('返信1');
      const second = (await as(carol).get(`${replies()}?cursor=${first.nextCursor}`).expect(200)).body as {
        items: { body: string; user: { username: string } }[];
        nextCursor: string | null;
      };
      expect([second.items.map((r) => r.body), second.items[0]?.user.username, second.nextCursor]).toEqual([['返信21'], 'bob', null]);
    });

    it('AC-05 返信がなければ空の一覧。読めない続きの印は 400、ないレビューは 404', async () => {
      expect((await as(bob).get(replies()).expect(200)).body).toEqual({ items: [], nextCursor: null });
      expect((await as(bob).get(`${replies()}?cursor=abc`).expect(400)).body.code).toBe('BAD_REQUEST');
      expect((await as(bob).get(replies('999')).expect(404)).body.code).toBe('NOT_FOUND');
      expect((await as(bob).post(replies('999'), { body: '返信' }).expect(404)).body.code).toBe('NOT_FOUND');
    });

    it('AC-06 自分の返信を消すと 200 で、新しい返信数を返す', async () => {
      const id = await reply(bob);
      await reply(carol);
      expect((await as(bob).delete(`/api/replies/${id}`).expect(200)).body).toEqual({ replyCount: 1 });
      expect((await as(bob).get(replies()).expect(200)).body.items).toHaveLength(1);
    });

    it('AC-07 ほかの人の返信は、レビューを書いた人でも消せない（404）。ない返信も 404。何も変わらない', async () => {
      const id = await reply(bob);
      for (const res of [
        await as(alice).delete(`/api/replies/${id}`),
        await as(carol).delete(`/api/replies/${id}`),
        await as(bob).delete('/api/replies/999'),
      ]) {
        expect([res.status, res.body.code]).toEqual([404, 'NOT_FOUND']);
      }
      expect((await countsSeenBy(alice)).replyCount).toBe(1);
    });

    it('AC-08 ログインしていないと 401。送り元（Origin）のない書きこみは 403', async () => {
      const id = await reply(bob);
      expect((await request(server()).get(replies())).status).toBe(401);
      expect((await request(server()).post(replies()).set('Origin', TEST_ORIGIN).send({ body: 'x' })).status).toBe(401);
      expect((await request(server()).delete(`/api/replies/${id}`).set('Origin', TEST_ORIGIN)).status).toBe(401);
      const noOrigin = await request(server()).post(replies()).set('Cookie', bob).send({ body: 'x' });
      expect([noOrigin.status, noOrigin.body.code]).toEqual([403, 'ORIGIN_NOT_ALLOWED']);
    });
  });

  describe('レビューを直す・消すとき', () => {
    it('AC-09 直しても数と返信は残る。消すと、返信と参考になったも一緒に消える（受け入れ条件 3章 10・12）', async () => {
      await as(bob).put(helpful()).expect(200);
      await reply(bob);
      await request(server())
        .put(`/api/reviews/${reviewId}`)
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', alice)
        .field('bookTitle', '直した書名')
        .field('status', 'FINISHED')
        .field('rating', '5')
        .field('body', '直した感想')
        .expect(200);
      expect(await countsSeenBy(bob)).toEqual({ helpfulCount: 1, helpfulByMe: true, replyCount: 1 });
      expect((await as(bob).get(replies()).expect(200)).body.items).toHaveLength(1);

      await as(alice).delete(`/api/reviews/${reviewId}`).expect(204);
      expect([await prisma.reply.count(), await prisma.helpful.count()]).toEqual([0, 0]);
    });
  });
});
