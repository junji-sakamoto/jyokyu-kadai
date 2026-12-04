/**
 * 写真の窓口テスト（docs/テスト設計/03_窓口.md AP-01〜10）。
 * 根拠：docs/機能定義書/05_写真.md。使い捨ての MySQL と LocalStack（global-setup.ts）を使う
 */
import { INestApplication } from '@nestjs/common';
import sharp from 'sharp';
import request, { type Test } from 'supertest';
import type { App } from 'supertest/types.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { MAX_PHOTO_BYTES } from '../src/reviews/reviews.controller.js';
import { createTestApp, TEST_ORIGIN } from './support/create-test-app.js';
import { createTestPrisma, resetDatabase } from './support/database.js';
import { createTestS3, keyOf } from './support/s3.js';

type Fields = Record<string, string>;
const valid: Fields = { bookTitle: '星の王子さま', status: 'READING', rating: '4', body: '表紙がきれいだった。' };

interface Photo {
  data: Buffer;
  name: string;
}

interface ReviewBody {
  id: string;
  photoUrl: string | null;
}

/** 横 40・縦 20 の写真。jpeg には撮った場所（GPS）と向き（90度回す）を入れる */
async function makePhoto(format: 'jpeg' | 'png' | 'webp'): Promise<Photo> {
  const image = sharp({ create: { width: 40, height: 20, channels: 3, background: '#3366cc' } });
  const data =
    format === 'jpeg'
      ? await image
          .jpeg()
          .withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '35/1 41/1 0/1' } })
          .withMetadata({ orientation: 6 })
          .toBuffer()
      : await image.toFormat(format).toBuffer();
  return { data, name: `book.${format}` };
}

/** 写真の後ろを 0 で埋めて、ちょうど size バイトにする（sharp は後ろの余りを読み飛ばす） */
function padTo(photo: Photo, size: number): Photo {
  return { ...photo, data: Buffer.concat([photo.data, Buffer.alloc(size - photo.data.length)]) };
}

describe('写真 (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const s3 = createTestS3();
  let alice: string;
  let bob: string;

  const server = () => app.getHttpServer();

  function send(req: Test, cookie: string, fields: Fields, photo?: Photo): Test {
    void req.set('Origin', TEST_ORIGIN).set('Cookie', cookie);
    for (const [name, value] of Object.entries(fields)) void req.field(name, value);
    if (photo) void req.attach('photo', photo.data, photo.name);
    return req;
  }
  const post = (cookie: string, photo?: Photo, fields: Fields = valid) =>
    send(request(server()).post('/api/reviews'), cookie, fields, photo);
  const put = (cookie: string, id: string, fields: Fields, photo?: Photo) =>
    send(request(server()).put(`/api/reviews/${id}`), cookie, { ...valid, ...fields }, photo);
  const keyFromBody = (body: ReviewBody) => keyOf(body.photoUrl ?? '', s3.bucket);

  async function signUp(username: string): Promise<string> {
    const res = await request(server())
      .post('/api/auth/register')
      .set('Origin', TEST_ORIGIN)
      .send({ email: `${username}@example.com`, password: 'password123', username })
      .expect(201);
    const cookies = res.headers['set-cookie'] as unknown as string[];
    return (cookies.find((c) => c.startsWith('access_token=')) ?? '').split(';')[0] ?? '';
  }

  async function postWithPhoto(): Promise<{ id: string; key: string }> {
    const body = (await post(alice, await makePhoto('jpeg')).expect(201)).body as ReviewBody;
    return { id: body.id, key: keyFromBody(body) };
  }

  beforeAll(async () => {
    app = await createTestApp();
    prisma = createTestPrisma();
    await prisma.$connect();
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    await s3.clear();
    alice = await signUp('alice');
    bob = await signUp('bob');
  });

  afterAll(async () => {
    s3.destroy();
    await prisma.$disconnect();
    await app.close();
  });

  describe('付ける', () => {
    it('AP-01 JPEG を付けて投稿すると、S3 に保存し、1時間の期限付き URL で見られる', async () => {
      const body = (await post(alice, await makePhoto('jpeg')).expect(201)).body as ReviewBody;
      const url = new URL(body.photoUrl ?? '');
      expect(url.searchParams.get('X-Amz-Expires')).toBe('3600');
      expect(url.searchParams.get('X-Amz-Signature')).toBeTruthy();
      const key = keyFromBody(body);
      expect(key).toMatch(/^reviews\/\d{4}\/\d{2}\/[0-9a-f]{32}\.jpg$/);
      // データベースには、キーだけを持つ
      expect((await prisma.review.findUniqueOrThrow({ where: { id: BigInt(body.id) } })).imageKey).toBe(key);

      const res = await fetch(url);
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toBe('image/jpeg');
    });

    it('AP-02 PNG・WebP も付けられ、その形式の Content-Type で保存する', async () => {
      for (const [format, type] of [
        ['png', 'image/png'],
        ['webp', 'image/webp'],
      ] as const) {
        const body = (await post(alice, await makePhoto(format)).expect(201)).body as ReviewBody;
        expect((await s3.get(keyFromBody(body))).contentType).toBe(type);
      }
    });

    it('AP-03 保存した写真には、撮った場所（GPS）などの情報が残らず、向きは写真に反映されている', async () => {
      const { key } = await postWithPhoto();
      const saved = await sharp((await s3.get(key)).body).metadata();
      expect(saved.exif).toBeUndefined();
      expect([saved.width, saved.height]).toEqual([20, 40]);
    });

    it('AP-04 大きさの境目：5MB ちょうどは付けられ、1バイトでも超えると 413', async () => {
      const photo = await makePhoto('png');
      await post(alice, padTo(photo, MAX_PHOTO_BYTES)).expect(201);
      const res = await post(alice, padTo(photo, MAX_PHOTO_BYTES + 1)).expect(413);
      expect(res.body).toMatchObject({ code: 'PAYLOAD_TOO_LARGE', detail: '写真は5MBまでです' });
      expect(await s3.keys()).toHaveLength(1);
    });

    it.each([
      ['GIF', { data: Buffer.from('GIF89a\x01\x00\x01\x00\x00\x00\x00;', 'latin1'), name: 'book.gif' }],
      ['PDF', { data: Buffer.from('%PDF-1.7\n'), name: 'book.pdf' }],
      ['拡張子だけ .jpg に変えた文字のファイル', { data: Buffer.from('これは写真ではない'), name: 'book.jpg' }],
      ['先頭だけ JPEG のこわれたファイル', { data: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x01]), name: 'book.jpg' }],
    ])('AP-05 ほかの形式（%s）は 400 で、レビューも写真も保存しない', async (_label, photo) => {
      const res = await post(alice, photo).expect(400);
      expect(res.body.code).toBe('VALIDATION_FAILED');
      expect(res.body.errors.photo).toEqual(['写真は JPEG、PNG、WebP のどれかにしてください']);
      expect(await prisma.review.count()).toBe(0);
      expect(await s3.keys()).toEqual([]);
    });

    it('AP-06 写真を2つ送ると 400。投稿で removePhoto を送っても 400', async () => {
      const photo = await makePhoto('png');
      await post(alice, photo).attach('photo', photo.data, 'second.png').expect(400);
      await post(alice, undefined, { ...valid, removePhoto: 'true' }).expect(400);
      expect(await prisma.review.count()).toBe(0);
    });
  });

  describe('差しかえる・外す', () => {
    it('AP-07 差しかえると新しいキーになり、古い写真は S3 から消える。写真を送らなければ今のまま', async () => {
      const { id, key } = await postWithPhoto();
      const kept = (await put(alice, id, { body: '写真は変えない' }).expect(200)).body as ReviewBody;
      expect(keyFromBody(kept)).toBe(key);

      const replaced = (await put(alice, id, {}, await makePhoto('webp')).expect(200)).body as ReviewBody;
      const newKey = keyFromBody(replaced);
      expect(newKey).toMatch(/\.webp$/);
      expect(await s3.exists(key)).toBe(false);
      expect(await s3.keys()).toEqual([newKey]);
    });

    it('AP-08 removePhoto=true で外すと、photoUrl は null になり、写真は S3 から消える', async () => {
      const { id, key } = await postWithPhoto();
      const res = await put(alice, id, { removePhoto: 'true' }).expect(200);
      expect(res.body.photoUrl).toBeNull();
      expect(await s3.exists(key)).toBe(false);
    });

    it('AP-09 写真と removePhoto を両方送る、removePhoto が true でない、他人のレビューに送る、はどれも何も変えない', async () => {
      const { id, key } = await postWithPhoto();
      await put(alice, id, { removePhoto: 'true' }, await makePhoto('png')).expect(400);
      const res = await put(alice, id, { removePhoto: 'false' }).expect(400);
      expect(res.body.errors.removePhoto).toEqual(['写真を外すときは true を送ってください']);
      await put(bob, id, { removePhoto: 'true' }).expect(404);
      await put(bob, id, {}, await makePhoto('png')).expect(404);
      expect(await s3.keys()).toEqual([key]);
    });
  });

  describe('出す・消す', () => {
    it('AP-10 ほかの人にも、タイムラインと詳細で写真の URL が渡る。写真のないレビューは null', async () => {
      const { id } = await postWithPhoto();
      await post(alice).expect(201);
      const timeline = (await request(server()).get('/api/reviews').set('Cookie', bob).expect(200)).body as { items: ReviewBody[] };
      expect(timeline.items.map((item) => item.photoUrl === null)).toEqual([true, false]);
      const detail = (await request(server()).get(`/api/reviews/${id}`).set('Cookie', bob).expect(200)).body as ReviewBody;
      expect((await fetch(detail.photoUrl ?? '')).status).toBe(200);
    });

    it('AP-11 レビューを消すと、S3 の写真も消える。他人は消せず、写真も残る', async () => {
      const { id, key } = await postWithPhoto();
      await request(server()).delete(`/api/reviews/${id}`).set('Origin', TEST_ORIGIN).set('Cookie', bob).expect(404);
      expect(await s3.exists(key)).toBe(true);
      await request(server()).delete(`/api/reviews/${id}`).set('Origin', TEST_ORIGIN).set('Cookie', alice).expect(204);
      expect(await s3.exists(key)).toBe(false);
    });
  });
});
