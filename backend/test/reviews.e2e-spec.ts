/**
 * 読書レビューとタイムラインの窓口テスト（docs/テスト設計/03_窓口.md AR-01〜21）。
 * 根拠：docs/機能定義書/02_読書レビューとタイムライン.md、docs/画面設計.md 13章
 */
import { INestApplication } from '@nestjs/common';
import request, { type Test } from 'supertest';
import type { App } from 'supertest/types.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp, TEST_ORIGIN } from './support/create-test-app.js';
import { createTestPrisma, resetDatabase } from './support/database.js';

/** 投稿で送る項目（multipart では、どれも文字で送る） */
type Fields = Record<string, string>;
const valid: Fields = {
  bookTitle: '星の王子さま',
  author: 'サン＝テグジュペリ',
  status: 'READING',
  rating: '4',
  body: '大人になってから読むと、まったく違う本に見えた。',
};

/** multipart/form-data の項目を付ける */
function withFields(req: Test, fields: Fields): Test {
  for (const [name, value] of Object.entries(fields)) void req.field(name, value);
  return req;
}

describe('読書レビューとタイムライン (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  /** ログインした2人の Cookie（access_token=…） */
  let alice: string;
  let bob: string;

  const server = () => app.getHttpServer();
  const as = (cookie: string) => ({
    get: (path: string) => request(server()).get(path).set('Cookie', cookie),
    post: (fields: Fields) => withFields(request(server()).post('/api/reviews').set('Origin', TEST_ORIGIN).set('Cookie', cookie), fields),
    put: (id: string, fields: Fields) =>
      withFields(request(server()).put(`/api/reviews/${id}`).set('Origin', TEST_ORIGIN).set('Cookie', cookie), fields),
    patch: (id: string, status: string) =>
      request(server()).patch(`/api/reviews/${id}/status`).set('Origin', TEST_ORIGIN).set('Cookie', cookie).send({ status }),
    delete: (id: string) => request(server()).delete(`/api/reviews/${id}`).set('Origin', TEST_ORIGIN).set('Cookie', cookie),
  });

  async function signUp(username: string): Promise<string> {
    const res = await request(server())
      .post('/api/auth/register')
      .set('Origin', TEST_ORIGIN)
      .send({ email: `${username}@example.com`, password: 'password123', username })
      .expect(201);
    const cookies = res.headers['set-cookie'] as unknown as string[];
    return (cookies.find((c) => c.startsWith('access_token=')) ?? '').split(';')[0] ?? '';
  }

  async function postReview(cookie: string, fields: Fields = valid): Promise<{ id: string }> {
    return (await as(cookie).post(fields).expect(201)).body as { id: string };
  }

  beforeAll(async () => {
    app = await createTestApp();
    prisma = createTestPrisma();
    await prisma.$connect();
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    alice = await signUp('alice');
    bob = await signUp('bob');
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await app.close();
  });

  describe('投稿', () => {
    it('AR-01 multipart で投稿すると 201 で、7章の形のレビューを返す', async () => {
      const res = await as(alice).post(valid).expect(201);
      expect(res.body).toEqual({
        id: expect.stringMatching(/^\d+$/),
        user: { id: expect.stringMatching(/^\d+$/), username: 'alice', displayName: 'alice' },
        bookTitle: '星の王子さま',
        author: 'サン＝テグジュペリ',
        rating: 4,
        status: 'READING',
        body: valid.body,
        photoUrl: null,
        helpfulCount: 0,
        helpfulByMe: false,
        replyCount: 0,
        finishedAt: null,
        createdAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/),
        editedAt: null,
      });
    });

    it('AR-02 読了で投稿すると、読了の日時は投稿した日時と同じ', async () => {
      const res = await as(alice)
        .post({ ...valid, status: 'FINISHED' })
        .expect(201);
      expect(res.body.finishedAt).toBe(res.body.createdAt);
    });

    it('AR-03 前後の空白と改行は取り除き、途中の改行は残す。著者が空なら null', async () => {
      const res = await as(alice)
        .post({ ...valid, bookTitle: '  題  ', author: '   ', body: '\n 1行目\n2行目 \n' })
        .expect(201);
      expect([res.body.bookTitle, res.body.author, res.body.body]).toEqual(['題', null, '1行目\n2行目']);
    });

    it.each([
      ['書籍名 100文字', { bookTitle: 'あ'.repeat(100) }, 201],
      ['書籍名 101文字', { bookTitle: 'あ'.repeat(101) }, 400],
      ['書籍名 絵文字100文字', { bookTitle: '📚'.repeat(100) }, 201],
      ['著者 50文字', { author: 'a'.repeat(50) }, 201],
      ['著者 51文字', { author: 'a'.repeat(51) }, 400],
      ['感想 1000文字', { body: 'あ'.repeat(1000) }, 201],
      ['感想 1001文字', { body: 'あ'.repeat(1001) }, 400],
      ['感想 絵文字1000文字', { body: '😀'.repeat(1000) }, 201],
      ['感想 異体字セレクタ付き 1000文字', { body: '❤️'.repeat(500) }, 201],
    ])('AR-04 文字数の境目：%s は %i', async (_label, over, status) => {
      await as(alice)
        .post({ ...valid, ...over })
        .expect(status);
    });

    it('AR-05 入力の誤りは 400 VALIDATION_FAILED で、項目ごとに画面と同じ文言を返す', async () => {
      const res = await as(alice)
        .post({ bookTitle: ' ', status: 'DONE', rating: '0', body: 'あ'.repeat(1001) })
        .expect(400);
      expect(res.body.code).toBe('VALIDATION_FAILED');
      expect(res.body.errors).toEqual({
        bookTitle: ['書籍名を入力してください'],
        status: ['ステータスを選んでください'],
        rating: ['星評価を選んでください'],
        body: ['感想は1000文字以内にしてください（今は1001文字）'],
      });
    });

    it.each(['', '6', '3.5', 'abc'])('AR-06 星評価「%s」は断る', async (rating) => {
      const res = await as(alice)
        .post({ ...valid, rating })
        .expect(400);
      expect(res.body.errors.rating).toEqual(['星評価を選んでください']);
    });

    it('AR-07 知らない項目（書いた人の ID など）は断る', async () => {
      const res = await as(alice)
        .post({ ...valid, userId: '999' })
        .expect(400);
      expect(res.body.errors.userId).toEqual(['知らない項目です']);
    });

    it('AR-08 photo 以外の名前のファイルは受け取らない（写真は test/photos.e2e-spec.ts。#71）', async () => {
      await withFields(request(server()).post('/api/reviews').set('Origin', TEST_ORIGIN).set('Cookie', alice), valid)
        .attach('image', Buffer.from('x'), 'a.jpg')
        .expect(400);
    });

    it('AR-09 `<script>` もそのままの文字で保存して返す', async () => {
      const text = '<script>alert(1)</script>';
      const res = await as(alice)
        .post({ ...valid, bookTitle: text, body: text })
        .expect(201);
      expect([res.body.bookTitle, res.body.body]).toEqual([text, text]);
    });
  });

  describe('タイムラインと詳細', () => {
    it('AR-10 全員のレビューを新しい順に返す。21件あれば20件と続きの印、続きを頼むと残りの1件と null', async () => {
      for (let i = 0; i < 21; i++) await postReview(i % 2 === 0 ? alice : bob, { ...valid, bookTitle: `本${i}` });
      const first = (await as(bob).get('/api/reviews').expect(200)).body;
      expect(first.items).toHaveLength(20);
      expect(first.items[0].bookTitle).toBe('本20');
      expect(first.nextCursor).toEqual(expect.any(String));
      const second = (await as(bob).get(`/api/reviews?tab=all&cursor=${first.nextCursor}`).expect(200)).body;
      expect(second).toEqual({ items: [expect.objectContaining({ bookTitle: '本0' })], nextCursor: null });
    });

    it('AR-11 知らないタブは 400（「フォロー中」は段階5で足した。AF-08。#86）', async () => {
      const res = await as(alice).get('/api/reviews?tab=friends').expect(400);
      expect(res.body.errors.tab).toEqual(['知らないタブです']);
    });

    it('AR-12 読めない続きの印は 400', async () => {
      const res = await as(alice).get('/api/reviews?cursor=broken').expect(400);
      expect(res.body.code).toBe('BAD_REQUEST');
    });

    it('AR-13 ほかの人のレビューの詳細も見られる。ない ID、数字でない ID は 404', async () => {
      const { id } = await postReview(alice);
      expect((await as(bob).get(`/api/reviews/${id}`).expect(200)).body.id).toBe(id);
      for (const bad of ['999999', 'abc', '0', '99999999999999999999999']) {
        expect((await as(bob).get(`/api/reviews/${bad}`).expect(404)).body.code).toBe('NOT_FOUND');
      }
    });
  });

  describe('修正、ステータスの変更、削除', () => {
    it('AR-14 修正すると、すべての項目が変わり、editedAt が入る。投稿した日時と並び順は変わらない', async () => {
      const first = await postReview(alice, { ...valid, bookTitle: '古い' });
      await postReview(alice, { ...valid, bookTitle: '新しい' });
      const res = await as(alice)
        .put(first.id, { ...valid, bookTitle: '直した', author: '', rating: '5', status: 'FINISHED' })
        .expect(200);
      expect(res.body).toMatchObject({ bookTitle: '直した', author: null, rating: 5, status: 'FINISHED' });
      expect(res.body.editedAt).toEqual(expect.any(String));
      expect(res.body.finishedAt).toBe(res.body.editedAt);
      const list = (await as(alice).get('/api/reviews').expect(200)).body.items as { bookTitle: string }[];
      expect(list.map((r) => r.bookTitle)).toEqual(['新しい', '直した']);
    });

    it('AR-15 修正でも入力を確かめる', async () => {
      const { id } = await postReview(alice);
      const res = await as(alice)
        .put(id, { ...valid, body: '' })
        .expect(400);
      expect(res.body.errors.body).toEqual(['感想を入力してください']);
    });

    it('AR-16 読了にすると読了の日時が入り、もう一度読了にしても変わらない。読書中に戻すと空になる', async () => {
      const { id } = await postReview(alice);
      const finished = (await as(alice).patch(id, 'FINISHED').expect(200)).body;
      expect(finished.status).toBe('FINISHED');
      expect(finished.finishedAt).toEqual(expect.any(String));
      const again = (await as(alice).patch(id, 'FINISHED').expect(200)).body;
      expect([again.finishedAt, again.editedAt]).toEqual([finished.finishedAt, finished.editedAt]);
      const reading = (await as(alice).patch(id, 'READING').expect(200)).body;
      expect([reading.status, reading.finishedAt]).toEqual(['READING', null]);
    });

    it('AR-21 読了にする頼みが同時に2回届いても、読了の日時は1つにそろう（#57）', async () => {
      const id = (await as(alice).post(valid).expect(201)).body.id as string;
      const [a, b] = await Promise.all([as(alice).patch(id, 'FINISHED'), as(alice).patch(id, 'FINISHED')]);
      expect([a.status, b.status]).toEqual([200, 200]);
      const now = (await as(alice).get(`/api/reviews/${id}`).expect(200)).body;
      expect([a.body.finishedAt, b.body.finishedAt]).toEqual([now.finishedAt, now.finishedAt]);
    });

    it('AR-17 知らないステータスは 400', async () => {
      const { id } = await postReview(alice);
      expect((await as(alice).patch(id, 'DONE').expect(400)).body.errors.status).toEqual(['ステータスを選んでください']);
    });

    it('AR-18 消すと 204 で、そのあとは 404', async () => {
      const { id } = await postReview(alice);
      await as(alice).delete(id).expect(204);
      await as(alice).get(`/api/reviews/${id}`).expect(404);
      await as(alice).delete(id).expect(404);
    });

    it('AR-19 他人のレビューは、直す・ステータスを変える・消すのどれも 404 で、何も変わらない', async () => {
      const { id } = await postReview(alice);
      for (const res of [
        await as(bob).put(id, { ...valid, bookTitle: '乗っ取り' }),
        await as(bob).patch(id, 'FINISHED'),
        await as(bob).delete(id),
      ]) {
        expect([res.status, res.body.code]).toEqual([404, 'NOT_FOUND']);
      }
      const now = (await as(alice).get(`/api/reviews/${id}`).expect(200)).body;
      expect([now.bookTitle, now.status, now.editedAt]).toEqual(['星の王子さま', 'READING', null]);
    });
  });

  describe('ログインと送り元', () => {
    it('AR-20 ログインしていないと、どの窓口も 401。送り元（Origin）のない書きこみは 403', async () => {
      const { id } = await postReview(alice);
      const anonymous = [
        request(server()).get('/api/reviews'),
        request(server()).get(`/api/reviews/${id}`),
        withFields(request(server()).post('/api/reviews').set('Origin', TEST_ORIGIN), valid),
        request(server()).delete(`/api/reviews/${id}`).set('Origin', TEST_ORIGIN),
      ];
      for (const req of anonymous) expect((await req).status).toBe(401);
      const noOrigin = await withFields(request(server()).post('/api/reviews').set('Cookie', alice), valid);
      expect([noOrigin.status, noOrigin.body.code]).toEqual([403, 'ORIGIN_NOT_ALLOWED']);
    });
  });
});
