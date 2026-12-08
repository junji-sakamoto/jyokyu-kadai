/**
 * プロフィール・本棚・フォローの窓口テスト（docs/テスト設計/03_窓口.md AU-01〜08、AF-01〜09）。
 * 根拠：docs/機能定義書/06_プロフィール・本棚・フォロー.md、docs/受け入れ条件.md 5章、docs/画面設計.md 13章
 */
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp, TEST_ORIGIN } from './support/create-test-app.js';
import { createTestPrisma, resetDatabase } from './support/database.js';

describe('プロフィール・本棚・フォロー (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  /** ログインした3人の Cookie（access_token=…） */
  let alice: string;
  let bob: string;
  let carol: string;

  const server = () => app.getHttpServer();
  const as = (cookie: string) => ({
    get: (path: string) => request(server()).get(path).set('Cookie', cookie),
    put: (path: string) => request(server()).put(path).set('Origin', TEST_ORIGIN).set('Cookie', cookie),
    patch: (path: string, body: object) => request(server()).patch(path).set('Origin', TEST_ORIGIN).set('Cookie', cookie).send(body),
    delete: (path: string) => request(server()).delete(path).set('Origin', TEST_ORIGIN).set('Cookie', cookie),
  });
  const follow = (username: string) => `/api/users/${username}/follow`;

  async function signUp(username: string): Promise<string> {
    const res = await request(server())
      .post('/api/auth/register')
      .set('Origin', TEST_ORIGIN)
      .send({ email: `${username}@example.com`, password: 'password123', username })
      .expect(201);
    const cookies = res.headers['set-cookie'] as unknown as string[];
    return (cookies.find((c) => c.startsWith('access_token=')) ?? '').split(';')[0] ?? '';
  }

  async function postReview(cookie: string, bookTitle: string, status = 'READING'): Promise<string> {
    const res = await request(server())
      .post('/api/reviews')
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', cookie)
      .field('bookTitle', bookTitle)
      .field('status', status)
      .field('rating', '4')
      .field('body', '感想')
      .expect(201);
    return (res.body as { id: string }).id;
  }

  const userId = async (username: string) => (await prisma.user.findUniqueOrThrow({ where: { username } })).id;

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
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await app.close();
  });

  describe('プロフィールと本棚', () => {
    it('AU-01 ほかの人のプロフィールは 200 で、7章の形。@ID の大文字と小文字は区別しない', async () => {
      await postReview(bob, '読書中の本');
      await postReview(bob, '読了の本', 'FINISHED');
      await as(bob).put(follow('alice')).expect(200);
      const res = await as(alice).get('/api/users/BOB').expect(200);
      expect(res.body).toEqual({
        id: expect.stringMatching(/^\d+$/),
        username: 'bob',
        displayName: 'bob',
        bio: null,
        createdAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/),
        followingCount: 1,
        followerCount: 0,
        readingCount: 1,
        finishedCount: 1,
        followedByMe: false,
        followsMe: true,
      });
      // メールアドレスやパスワードのハッシュは返さない
      expect(JSON.stringify(res.body)).not.toMatch(/example\.com|password/);
    });

    it('AU-02 自分のプロフィールでは、followedByMe と followsMe は false', async () => {
      const res = await as(alice).get('/api/users/alice').expect(200);
      expect(res.body).toMatchObject({ username: 'alice', followedByMe: false, followsMe: false, followingCount: 0, followerCount: 0 });
    });

    it('AU-03 いない @ID は、プロフィール・本棚・一覧・フォロー・解除のどれも 404', async () => {
      for (const path of ['/api/users/nobody', '/api/users/nobody/reviews', '/api/users/nobody/following', '/api/users/nobody/followers']) {
        expect((await as(alice).get(path).expect(404)).body.code).toBe('NOT_FOUND');
      }
      await as(alice).put(follow('nobody')).expect(404);
      await as(alice).delete(follow('nobody')).expect(404);
    });

    it('AU-04 本棚は、初めは「読書中」。読了は読了した日の新しい順。形はタイムラインと同じ（helpfulByMe 付き）', async () => {
      const reading = await postReview(bob, '読書中の本');
      const first = await postReview(bob, '先に投稿した本');
      const second = await postReview(bob, 'あとに投稿した本', 'FINISHED');
      // 先に投稿した本を、あとから読了にする → 読了の順では先頭
      await request(server())
        .patch(`/api/reviews/${first}/status`)
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', bob)
        .send({ status: 'FINISHED' })
        .expect(200);
      await as(alice).put(`/api/reviews/${second}/helpful`).expect(200);
      const readingShelf = (await as(alice).get('/api/users/bob/reviews').expect(200)).body;
      expect(readingShelf.items.map((r: { id: string }) => r.id)).toEqual([reading]);
      const finishedShelf = (await as(alice).get('/api/users/bob/reviews?shelf=finished').expect(200)).body;
      expect(finishedShelf.items.map((r: { id: string }) => r.id)).toEqual([first, second]);
      expect(finishedShelf.items[1]).toMatchObject({ helpfulByMe: true, helpfulCount: 1, user: { username: 'bob' }, photoUrl: null });
      expect(finishedShelf.nextCursor).toBeNull();
      // 自分の本棚には、ほかの人のレビューは出ない
      expect((await as(alice).get('/api/users/alice/reviews?shelf=finished').expect(200)).body.items).toEqual([]);
    });

    it('AU-05 本棚は20件ずつ。続きを頼むと残りが出る。知らないタブと読めない続きの印は 400', async () => {
      const bobId = await userId('bob');
      const base = Date.UTC(2026, 11, 1);
      await prisma.review.createMany({
        data: Array.from({ length: 21 }, (_, i) => ({
          userId: bobId,
          bookTitle: `本${i}`,
          rating: 4,
          body: '感想',
          status: 'FINISHED' as const,
          createdAt: new Date(base),
          finishedAt: new Date(base + i * 1000),
        })),
      });
      const page1 = (await as(alice).get('/api/users/bob/reviews?shelf=finished').expect(200)).body;
      expect(page1.items).toHaveLength(20);
      expect(page1.items[0].bookTitle).toBe('本20');
      const page2 = (await as(alice).get(`/api/users/bob/reviews?shelf=finished&cursor=${page1.nextCursor}`).expect(200)).body;
      expect(page2).toEqual({ items: [expect.objectContaining({ bookTitle: '本0' })], nextCursor: null });
      expect((await as(alice).get('/api/users/bob/reviews?shelf=done').expect(400)).body.errors.shelf).toEqual(['知らないタブです']);
      expect((await as(alice).get('/api/users/bob/reviews?cursor=broken').expect(400)).body.code).toBe('BAD_REQUEST');
    });

    it('AU-06 編集すると 200 で直したプロフィールを返す。前後の空白は取り除き、自己紹介の途中の改行は残す。空の自己紹介は null', async () => {
      const res = await as(alice).patch('/api/me/profile', { displayName: '  山田太郎  ', bio: '\n 1行目\n2行目 📚 \n' }).expect(200);
      expect(res.body).toMatchObject({ username: 'alice', displayName: '山田太郎', bio: '1行目\n2行目 📚', followedByMe: false });
      expect((await as(bob).get('/api/users/alice').expect(200)).body).toMatchObject({ displayName: '山田太郎', bio: '1行目\n2行目 📚' });
      expect((await as(alice).patch('/api/me/profile', { displayName: '山田', bio: '   ' }).expect(200)).body.bio).toBeNull();
      expect((await as(alice).patch('/api/me/profile', { displayName: '山田', bio: 'あ' }).expect(200)).body.bio).toBe('あ');
      expect((await as(alice).patch('/api/me/profile', { displayName: '山田' }).expect(200)).body.bio).toBeNull();
      // ほかの人のプロフィールは変わらない
      expect((await as(alice).get('/api/users/bob').expect(200)).body.displayName).toBe('bob');
    });

    it('AU-07 入力の境目：表示名 空・50／51文字、自己紹介 160／161文字（絵文字も1文字）。画面と同じ文言', async () => {
      const patch = (body: object) => as(alice).patch('/api/me/profile', body);
      expect((await patch({ displayName: '   ' }).expect(400)).body.errors.displayName).toEqual(['表示名を入力してください']);
      await patch({ displayName: '📚'.repeat(50) }).expect(200);
      expect((await patch({ displayName: 'あ'.repeat(51) }).expect(400)).body.errors.displayName).toEqual([
        '表示名は50文字以内で入力してください',
      ]);
      await patch({ displayName: '山田', bio: '📚'.repeat(160) }).expect(200);
      expect((await patch({ displayName: '山田', bio: 'あ'.repeat(161) }).expect(400)).body.errors.bio).toEqual([
        '自己紹介は160文字以内で入力してください',
      ]);
      expect((await patch({ bio: 'x' }).expect(400)).body.errors.displayName).toEqual(['表示名を入力してください']);
    });

    it('AU-08 @ID やメールアドレスは変えられない（知らない項目は 400）', async () => {
      const res = await as(alice)
        .patch('/api/me/profile', { displayName: '山田', username: 'mallory', email: 'm@example.com' })
        .expect(400);
      expect(res.body.code).toBe('VALIDATION_FAILED');
      expect((await as(alice).get('/api/users/alice').expect(200)).body.displayName).toBe('alice');
    });
  });

  describe('フォロー', () => {
    it('AF-01 フォローすると 200 で { following: true, followerCount }。両方のプロフィールの数とつながりが変わる', async () => {
      expect((await as(alice).put(follow('bob')).expect(200)).body).toEqual({ following: true, followerCount: 1 });
      expect((await as(alice).get('/api/users/bob').expect(200)).body).toMatchObject({
        followerCount: 1,
        followedByMe: true,
        followsMe: false,
      });
      expect((await as(bob).get('/api/users/alice').expect(200)).body).toMatchObject({
        followingCount: 1,
        followedByMe: false,
        followsMe: true,
      });
      expect((await as(carol).put(follow('Bob')).expect(200)).body).toEqual({ following: true, followerCount: 2 });
    });

    it('AF-02 同じ人を何度フォローしても1回分。同時に6つ届いても数は1', async () => {
      await Promise.all(Array.from({ length: 6 }, () => as(alice).put(follow('bob')).expect(200)));
      expect((await as(alice).put(follow('bob')).expect(200)).body).toEqual({ following: true, followerCount: 1 });
      expect(await prisma.follow.count()).toBe(1);
    });

    it('AF-03 自分自身はフォローできない（400 SELF_ACTION）。@ID の大文字と小文字を変えても同じ。行はできない', async () => {
      for (const name of ['alice', 'ALICE']) {
        const res = await as(alice).put(follow(name)).expect(400);
        expect(res.body.code).toBe('SELF_ACTION');
      }
      expect(await prisma.follow.count()).toBe(0);
      expect((await as(alice).get('/api/users/alice').expect(200)).body).toMatchObject({ followingCount: 0, followerCount: 0 });
    });

    it('AF-04 解除すると 200 で { following: false, followerCount }。フォローしていなくても同じ', async () => {
      await as(alice).put(follow('bob')).expect(200);
      expect((await as(alice).delete(follow('bob')).expect(200)).body).toEqual({ following: false, followerCount: 0 });
      expect((await as(alice).delete(follow('bob')).expect(200)).body).toEqual({ following: false, followerCount: 0 });
      expect((await as(alice).get('/api/users/bob').expect(200)).body).toMatchObject({ followerCount: 0, followedByMe: false });
    });

    it('AF-05 一覧は、フォローした日の新しい順に、7章の形で出る。つながりは見ている人から見たもの', async () => {
      await as(alice).put(follow('bob')).expect(200);
      await as(alice).put(follow('carol')).expect(200);
      await as(carol).put(follow('alice')).expect(200);
      await prisma.user.update({ where: { username: 'carol' }, data: { bio: '自己紹介' } });
      // carol をあとでフォローした → 先頭。並びが日時で決まるように、bob のフォローを1時間前にする
      await prisma.follow.updateMany({ where: { followeeId: await userId('bob') }, data: { createdAt: new Date(Date.now() - 3600_000) } });
      const following = (await as(bob).get('/api/users/alice/following').expect(200)).body;
      expect(following).toEqual({
        items: [
          { id: expect.any(String), username: 'carol', displayName: 'carol', bio: '自己紹介', followedByMe: false, followsMe: false },
          { id: expect.any(String), username: 'bob', displayName: 'bob', bio: null, followedByMe: false, followsMe: false },
        ],
        nextCursor: null,
      });
      // alice から見ると、carol はフォローしていて、フォローもされている
      const seenByAlice = (await as(alice).get('/api/users/alice/following').expect(200)).body.items;
      expect(seenByAlice[0]).toMatchObject({ username: 'carol', followedByMe: true, followsMe: true });
      const followers = (await as(alice).get('/api/users/bob/followers').expect(200)).body.items;
      expect(followers).toEqual([expect.objectContaining({ username: 'alice', followedByMe: false, followsMe: false })]);
      expect(
        (await as(alice).get('/api/users/carol/following').expect(200)).body.items.map((u: { username: string }) => u.username),
      ).toEqual(['alice']);
    });

    it('AF-06 一覧は20人ずつ。続きを頼むと残りが出る。読めない続きの印は 400', async () => {
      const aliceId = await userId('alice');
      const base = Date.UTC(2026, 11, 1);
      for (let i = 0; i < 21; i++) {
        const fan = await prisma.user.create({
          data: { email: `fan${i}@example.com`, passwordHash: 'x', username: `fan${i}`, displayName: `fan${i}` },
        });
        await prisma.follow.create({ data: { followerId: fan.id, followeeId: aliceId, createdAt: new Date(base + i * 1000) } });
      }
      const page1 = (await as(bob).get('/api/users/alice/followers').expect(200)).body;
      expect(page1.items).toHaveLength(20);
      expect(page1.items[0].username).toBe('fan20');
      const page2 = (await as(bob).get(`/api/users/alice/followers?cursor=${page1.nextCursor}`).expect(200)).body;
      expect(page2).toEqual({ items: [expect.objectContaining({ username: 'fan0' })], nextCursor: null });
      expect((await as(bob).get('/api/users/alice/following?cursor=broken').expect(400)).body.code).toBe('BAD_REQUEST');
    });

    it('AF-07 ログインしていないと 401。送り元（Origin）のないフォロー・解除・編集は 403', async () => {
      await request(server()).get('/api/users/alice').expect(401);
      await request(server()).get('/api/users/alice/followers').expect(401);
      await request(server()).put(follow('bob')).set('Origin', TEST_ORIGIN).expect(401);
      expect((await request(server()).put(follow('bob')).set('Cookie', alice).expect(403)).body.code).toBe('ORIGIN_NOT_ALLOWED');
      await request(server()).delete(follow('bob')).set('Cookie', alice).expect(403);
      await request(server()).patch('/api/me/profile').set('Cookie', alice).send({ displayName: 'x' }).expect(403);
      expect(await prisma.follow.count()).toBe(0);
    });

    it('AF-08 タイムラインの「フォロー中」は、自分とフォローしている人のレビューだけ。誰もフォローしていなければ自分のだけ', async () => {
      const mine = await postReview(alice, 'alice の本');
      const bobs = await postReview(bob, 'bob の本');
      await postReview(carol, 'carol の本');
      const timeline = async (cookie: string) =>
        (await as(cookie).get('/api/reviews?tab=following').expect(200)).body.items.map((r: { id: string }) => r.id);
      expect(await timeline(alice)).toEqual([mine]);
      await as(alice).put(follow('bob')).expect(200);
      expect(await timeline(alice)).toEqual([bobs, mine]);
      await as(alice).delete(follow('bob')).expect(200);
      expect(await timeline(alice)).toEqual([mine]);
      // 「全体」は全員分
      expect((await as(alice).get('/api/reviews?tab=all').expect(200)).body.items).toHaveLength(3);
    });

    it('AF-09 フォローしている人を消すと（ユーザーの削除）、フォローも消え、数が減る', async () => {
      await as(alice).put(follow('bob')).expect(200);
      await as(carol).put(follow('alice')).expect(200);
      await prisma.user.delete({ where: { username: 'bob' } });
      expect((await as(alice).get('/api/users/alice').expect(200)).body).toMatchObject({ followingCount: 0, followerCount: 1 });
    });
  });
});
