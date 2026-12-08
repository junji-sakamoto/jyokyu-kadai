/**
 * ReviewsService の単体テスト（docs/テスト設計/02_サービス.md RS-01〜33）。
 * リポジトリと写真の処理（PhotosService）をまね（vi.fn()）にして、分かれ道をすべて通す。
 */
import { AppException } from '../common/errors/app.exception.js';
import type { PhotosService } from '../photos/photos.service.js';
import type { ReviewInputDto } from './dto/review-input.dto.js';
import { decodeCursor, encodeCursor } from '../common/pagination/keyset-cursor.js';
import type { ReviewsRepository, ReviewWithUser } from './reviews.repository.js';
import { finishedAtFor, PAGE_SIZE, ReviewsService } from './reviews.service.js';

const NOW = new Date('2026-12-04T03:00:00.000Z');
const FINISHED_BEFORE = new Date('2026-12-01T05:00:00.000Z');

const review = (over: Partial<ReviewWithUser> = {}): ReviewWithUser => ({
  id: 10n,
  userId: 1n,
  bookTitle: '星の王子さま',
  author: null,
  rating: 4,
  status: 'READING',
  body: '感想',
  imageKey: null,
  helpfulCount: 0,
  replyCount: 0,
  finishedAt: null,
  createdAt: new Date('2026-12-03T00:00:00.000Z'),
  editedAt: null,
  user: { id: 1n, username: 'yamada', displayName: 'yamada' },
  ...over,
});

const input = (over: Partial<ReviewInputDto> = {}): ReviewInputDto => ({
  bookTitle: '星の王子さま',
  author: 'サン＝テグジュペリ',
  status: 'READING',
  rating: 4,
  body: '感想',
  ...over,
});

/** 送られてきた写真（中身はまねなので何でもよい） */
const PHOTO = new Uint8Array([0xff, 0xd8, 0xff]);
const NEW_KEY = 'reviews/2026/12/new.jpg';
const OLD_KEY = 'reviews/2026/11/old.jpg';

/** 見ている人（タイムラインと詳細） */
const VIEWER = 2n;

async function codeOf(promise: Promise<unknown>) {
  const error = await promise.catch((e: unknown) => e);
  expect(error).toBeInstanceOf(AppException);
  return (error as AppException).code;
}

describe('ReviewsService', () => {
  let repo: {
    findPage: ReturnType<typeof vi.fn>;
    findShelfPage: ReturnType<typeof vi.fn>;
    countShelves: ReturnType<typeof vi.fn>;
    findById: ReturnType<typeof vi.fn>;
    findForViewer: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    updateWithPhoto: ReturnType<typeof vi.fn>;
    changeStatusFrom: ReturnType<typeof vi.fn>;
    deleteOwn: ReturnType<typeof vi.fn>;
  };
  let photos: { save: ReturnType<typeof vi.fn>; remove: ReturnType<typeof vi.fn> };
  let service: ReviewsService;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    repo = {
      findPage: vi.fn(),
      findShelfPage: vi.fn().mockResolvedValue([]),
      countShelves: vi.fn().mockResolvedValue({ readingCount: 2, finishedCount: 5 }),
      findById: vi.fn(),
      findForViewer: vi.fn(),
      create: vi.fn().mockResolvedValue(review()),
      update: vi.fn().mockResolvedValue(review()),
      updateWithPhoto: vi.fn().mockResolvedValue({ review: review(), previousImageKey: null }),
      changeStatusFrom: vi.fn().mockResolvedValue(review()),
      deleteOwn: vi.fn().mockResolvedValue(true),
    };
    photos = { save: vi.fn().mockResolvedValue(NEW_KEY), remove: vi.fn().mockResolvedValue(undefined) };
    service = new ReviewsService(repo as unknown as ReviewsRepository, photos as unknown as PhotosService);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('タイムライン', () => {
    it('RS-01 初めは続きの印なしで、1件多く（21件）頼む', async () => {
      repo.findPage.mockResolvedValue([]);
      await service.list(VIEWER);
      expect(repo.findPage).toHaveBeenCalledWith(null, PAGE_SIZE + 1, VIEWER, 'all');
    });

    it('RS-02 21件返ってきたら20件だけを出し、20件目の日時と ID を続きの印にする', async () => {
      const rows = Array.from({ length: 21 }, (_, i) => review({ id: BigInt(100 - i) }));
      repo.findPage.mockResolvedValue(rows);
      const page = await service.list(VIEWER);
      expect(page.items).toHaveLength(20);
      expect(page.nextCursor).not.toBeNull();
      expect(decodeCursor(page.nextCursor ?? '')).toEqual({ createdAt: rows[19]?.createdAt, id: 81n });
    });

    it('RS-03 20件以下なら続きの印は null', async () => {
      repo.findPage.mockResolvedValue(Array.from({ length: 20 }, (_, i) => review({ id: BigInt(i + 1) })));
      expect((await service.list(VIEWER)).nextCursor).toBeNull();
      repo.findPage.mockResolvedValue([]);
      expect(await service.list(VIEWER)).toEqual({ items: [], nextCursor: null });
    });

    it('RS-04 続きの印を読んで、リポジトリに渡す', async () => {
      repo.findPage.mockResolvedValue([]);
      const cursor = { createdAt: new Date('2026-12-02T00:00:00.123Z'), id: 55n };
      await service.list(VIEWER, encodeCursor(cursor));
      expect(repo.findPage).toHaveBeenCalledWith(cursor, PAGE_SIZE + 1, VIEWER, 'all');
    });

    it.each([
      ['Base64URL でない', '!!!'],
      ['JSON でない', Buffer.from('abc').toString('base64url')],
      ['項目が足りない', Buffer.from('{"c":"2026-12-01T00:00:00.000Z"}').toString('base64url')],
      ['日時が読めない', Buffer.from('{"c":"x","i":"1"}').toString('base64url')],
      ['ID が数字でない', Buffer.from('{"c":"2026-12-01T00:00:00.000Z","i":"1a"}').toString('base64url')],
      ['null', Buffer.from('null').toString('base64url')],
    ])('RS-05 読めない続きの印（%s）は BAD_REQUEST', async (_label, text) => {
      expect(await codeOf(service.list(VIEWER, text))).toBe('BAD_REQUEST');
      expect(repo.findPage).not.toHaveBeenCalled();
    });

    it('RS-29 「フォロー中」のタブを、そのままリポジトリに渡す（#86）', async () => {
      repo.findPage.mockResolvedValue([]);
      await service.list(VIEWER, undefined, 'following');
      expect(repo.findPage).toHaveBeenCalledWith(null, PAGE_SIZE + 1, VIEWER, 'following');
    });
  });

  describe('本棚（#86）', () => {
    const OWNER = 1n;

    it('RS-30 タブのステータスで、持ち主のレビューを1件多く（21件）頼む。続きの印も読んで渡す', async () => {
      await service.shelf(VIEWER, OWNER, 'reading');
      expect(repo.findShelfPage).toHaveBeenCalledWith(OWNER, 'READING', null, PAGE_SIZE + 1, VIEWER);
      const cursor = { createdAt: new Date('2026-12-02T00:00:00.123Z'), id: 55n };
      await service.shelf(VIEWER, OWNER, 'finished', encodeCursor(cursor));
      expect(repo.findShelfPage).toHaveBeenLastCalledWith(OWNER, 'FINISHED', cursor, PAGE_SIZE + 1, VIEWER);
    });

    it('RS-31 続きの印の日時は、読書中なら投稿した日時、読了なら読了した日時', async () => {
      const rows = Array.from({ length: 21 }, (_, i) =>
        review({ id: BigInt(100 - i), status: 'FINISHED', finishedAt: new Date(Date.UTC(2026, 11, 3, 0, 0, 0, 999 - i)) }),
      );
      repo.findShelfPage.mockResolvedValue(rows);
      const finished = await service.shelf(VIEWER, OWNER, 'finished');
      expect(finished.items).toHaveLength(20);
      expect(decodeCursor(finished.nextCursor ?? '')).toEqual({ createdAt: rows[19]?.finishedAt, id: 81n });
      repo.findShelfPage.mockResolvedValue(rows.map((row) => ({ ...row, status: 'READING', finishedAt: null })));
      const reading = await service.shelf(VIEWER, OWNER, 'reading');
      expect(decodeCursor(reading.nextCursor ?? '')).toEqual({ createdAt: rows[19]?.createdAt, id: 81n });
      // 読了なのに読了の日時がない行（CHECK 制約で起きないが、型の備え）は、投稿した日時を使う
      repo.findShelfPage.mockResolvedValue(rows.map((row) => ({ ...row, finishedAt: null })));
      const fallback = await service.shelf(VIEWER, OWNER, 'finished');
      expect(decodeCursor(fallback.nextCursor ?? '')).toEqual({ createdAt: rows[19]?.createdAt, id: 81n });
    });

    it('RS-32 20件以下なら続きの印は null。読めない続きの印は BAD_REQUEST で、データベースを読まない', async () => {
      expect(await service.shelf(VIEWER, OWNER, 'finished')).toEqual({ items: [], nextCursor: null });
      repo.findShelfPage.mockClear();
      expect(await codeOf(service.shelf(VIEWER, OWNER, 'reading', '!!!'))).toBe('BAD_REQUEST');
      expect(repo.findShelfPage).not.toHaveBeenCalled();
    });

    it('RS-33 本棚の件数は、持ち主の ID でリポジトリに数えさせ、そのまま返す', async () => {
      expect(await service.countShelves(OWNER)).toEqual({ readingCount: 2, finishedCount: 5 });
      expect(repo.countShelves).toHaveBeenCalledWith(OWNER);
    });
  });

  describe('詳細', () => {
    it('RS-06 あれば返し、なければ NOT_FOUND。見ている人を渡す（helpfulByMe のため。#59）', async () => {
      repo.findForViewer.mockResolvedValueOnce({ ...review(), helpfulByMe: true });
      expect(await service.get(VIEWER, 10n)).toMatchObject({ id: 10n, helpfulByMe: true });
      expect(repo.findForViewer).toHaveBeenCalledWith(10n, VIEWER);
      repo.findForViewer.mockResolvedValueOnce(null);
      expect(await codeOf(service.get(VIEWER, 11n))).toBe('NOT_FOUND');
    });
  });

  describe('投稿', () => {
    it('RS-07 読書中で投稿すると、読了の日時は空。書いた人はログインしている人。著者がなければ null', async () => {
      await service.create(1n, input({ author: undefined }));
      expect(repo.create).toHaveBeenCalledWith(
        1n,
        { bookTitle: '星の王子さま', author: null, rating: 4, status: 'READING', body: '感想', finishedAt: null, imageKey: null },
        NOW,
      );
      expect(photos.save).not.toHaveBeenCalled();
    });

    it('RS-08 読了で投稿すると、読了の日時を投稿した日時と同じにする', async () => {
      await service.create(1n, input({ status: 'FINISHED' }));
      expect(repo.create).toHaveBeenCalledWith(1n, expect.objectContaining({ status: 'FINISHED', finishedAt: NOW }), NOW);
    });

    it('RS-19 写真があれば、先に S3 に保存し、そのキーでレビューを作る', async () => {
      await service.create(1n, input(), PHOTO);
      expect(photos.save).toHaveBeenCalledWith(PHOTO, NOW);
      expect(repo.create).toHaveBeenCalledWith(1n, expect.objectContaining({ imageKey: NEW_KEY }), NOW);
      expect(photos.save.mock.invocationCallOrder[0]).toBeLessThan(repo.create.mock.invocationCallOrder[0] ?? 0);
    });

    it('RS-20 レビューを保存できなければ、置いた写真を消してから、同じエラーを投げる', async () => {
      const failure = new Error('DB が落ちた');
      repo.create.mockRejectedValue(failure);
      await expect(service.create(1n, input(), PHOTO)).rejects.toBe(failure);
      expect(photos.remove).toHaveBeenCalledWith(NEW_KEY);
      // 写真がなければ、消すものはない
      photos.remove.mockClear();
      await expect(service.create(1n, input())).rejects.toBe(failure);
      expect(photos.remove).not.toHaveBeenCalled();
    });

    it('RS-21 写真を保存できなければ、レビューを作らない', async () => {
      photos.save.mockRejectedValue(new AppException('SERVICE_UNAVAILABLE'));
      expect(await codeOf(service.create(1n, input(), PHOTO))).toBe('SERVICE_UNAVAILABLE');
      expect(repo.create).not.toHaveBeenCalled();
    });

    it('RS-22 投稿で removePhoto を送ると BAD_REQUEST', async () => {
      expect(await codeOf(service.create(1n, input({ removePhoto: true })))).toBe('BAD_REQUEST');
      expect(repo.create).not.toHaveBeenCalled();
    });
  });

  describe('修正', () => {
    it('RS-09 自分のレビューを直すと、すべての項目を書き、edited_at を今にする', async () => {
      repo.findById.mockResolvedValue(review());
      await service.update(1n, 10n, input({ bookTitle: '新しい題', rating: 5 }));
      expect(repo.update).toHaveBeenCalledWith(10n, {
        bookTitle: '新しい題',
        author: 'サン＝テグジュペリ',
        rating: 5,
        status: 'READING',
        body: '感想',
        finishedAt: null,
        editedAt: NOW,
      });
      // 写真を変えないときは、S3 に触らない
      expect(repo.updateWithPhoto).not.toHaveBeenCalled();
      expect(photos.save).not.toHaveBeenCalled();
      expect(photos.remove).not.toHaveBeenCalled();
    });

    it('RS-10 他人のレビュー、ないレビューは NOT_FOUND で、何も変えない', async () => {
      repo.findById.mockResolvedValueOnce(review({ userId: 2n }));
      expect(await codeOf(service.update(1n, 10n, input()))).toBe('NOT_FOUND');
      repo.findById.mockResolvedValueOnce(null);
      expect(await codeOf(service.update(1n, 10n, input()))).toBe('NOT_FOUND');
      expect(repo.update).not.toHaveBeenCalled();
    });

    it('RS-11 確かめたあとで消されていたら NOT_FOUND', async () => {
      repo.findById.mockResolvedValue(review());
      repo.update.mockResolvedValue(null);
      expect(await codeOf(service.update(1n, 10n, input()))).toBe('NOT_FOUND');
    });

    it('RS-23 写真を差しかえると、新しいキーにしてから古い写真を消す。古い写真がなければ消さない', async () => {
      repo.findById.mockResolvedValue(review({ imageKey: OLD_KEY }));
      repo.updateWithPhoto.mockResolvedValue({ review: review({ imageKey: NEW_KEY }), previousImageKey: OLD_KEY });
      await service.update(1n, 10n, input(), PHOTO);
      expect(repo.updateWithPhoto).toHaveBeenCalledWith(10n, expect.objectContaining({ imageKey: NEW_KEY }));
      expect(repo.update).not.toHaveBeenCalled();
      expect(photos.remove).toHaveBeenCalledWith(OLD_KEY);
      expect(repo.updateWithPhoto.mock.invocationCallOrder[0]).toBeLessThan(photos.remove.mock.invocationCallOrder[0] ?? 0);

      photos.remove.mockClear();
      repo.findById.mockResolvedValue(review());
      repo.updateWithPhoto.mockResolvedValue({ review: review({ imageKey: NEW_KEY }), previousImageKey: null });
      await service.update(1n, 10n, input(), PHOTO);
      expect(photos.remove).not.toHaveBeenCalled();
    });

    it('RS-24 写真を外すと、キーを空にしてから古い写真を消す', async () => {
      repo.findById.mockResolvedValue(review({ imageKey: OLD_KEY }));
      repo.updateWithPhoto.mockResolvedValue({ review: review(), previousImageKey: OLD_KEY });
      await service.update(1n, 10n, input({ removePhoto: true }));
      expect(photos.save).not.toHaveBeenCalled();
      expect(repo.updateWithPhoto).toHaveBeenCalledWith(10n, expect.objectContaining({ imageKey: null }));
      expect(photos.remove).toHaveBeenCalledWith(OLD_KEY);
    });

    it('RS-28 消す古い写真は、確かめたときに読んだキーではなく、リポジトリが本当に置きかえたキー（同時の差しかえ。#79）', async () => {
      // 確かめたときは OLD_KEY だったが、そのあとでほかの頼みが別の写真に差しかえていた
      const OTHER_KEY = 'reviews/2026/12/other.jpg';
      repo.findById.mockResolvedValue(review({ imageKey: OLD_KEY }));
      repo.updateWithPhoto.mockResolvedValue({ review: review({ imageKey: NEW_KEY }), previousImageKey: OTHER_KEY });
      await service.update(1n, 10n, input(), PHOTO);
      expect(photos.remove).toHaveBeenCalledTimes(1);
      expect(photos.remove).toHaveBeenCalledWith(OTHER_KEY);
    });

    it('RS-25 差しかえで直せなかったら（確かめたあとで消された）、新しい写真を消し、古い写真は残す', async () => {
      repo.findById.mockResolvedValue(review({ imageKey: OLD_KEY }));
      repo.updateWithPhoto.mockResolvedValue(null);
      expect(await codeOf(service.update(1n, 10n, input(), PHOTO))).toBe('NOT_FOUND');
      expect(photos.remove).toHaveBeenCalledTimes(1);
      expect(photos.remove).toHaveBeenCalledWith(NEW_KEY);
    });

    it('RS-26 写真と removePhoto を両方送ると BAD_REQUEST で、何も変えない', async () => {
      expect(await codeOf(service.update(1n, 10n, input({ removePhoto: true }), PHOTO))).toBe('BAD_REQUEST');
      expect(repo.findById).not.toHaveBeenCalled();
      expect(photos.save).not.toHaveBeenCalled();
    });
  });

  describe('ステータスの変更', () => {
    it('RS-12 読書中から読了にすると、読了の日時と edited_at を今にする', async () => {
      repo.findById.mockResolvedValue(review());
      await service.changeStatus(1n, 10n, 'FINISHED');
      // 今のステータス（読書中）のときだけ変えるよう、リポジトリに伝える
      expect(repo.changeStatusFrom).toHaveBeenCalledWith(10n, 'READING', { status: 'FINISHED', finishedAt: NOW, editedAt: NOW });
    });

    it('RS-13 読了から読書中に戻すと、読了の日時を空にする', async () => {
      repo.findById.mockResolvedValue(review({ status: 'FINISHED', finishedAt: FINISHED_BEFORE }));
      await service.changeStatus(1n, 10n, 'READING');
      expect(repo.changeStatusFrom).toHaveBeenCalledWith(10n, 'FINISHED', { status: 'READING', finishedAt: null, editedAt: NOW });
    });

    it('RS-14 今と同じステータスなら、何も変えずに今のレビューを返す', async () => {
      const current = review({ status: 'FINISHED', finishedAt: FINISHED_BEFORE });
      repo.findById.mockResolvedValue(current);
      expect(await service.changeStatus(1n, 10n, 'FINISHED')).toBe(current);
      expect(repo.changeStatusFrom).not.toHaveBeenCalled();
    });

    it('RS-15 他人のレビューは NOT_FOUND', async () => {
      repo.findById.mockResolvedValue(review({ userId: 2n }));
      expect(await codeOf(service.changeStatus(1n, 10n, 'FINISHED'))).toBe('NOT_FOUND');
      expect(repo.changeStatusFrom).not.toHaveBeenCalled();
    });

    it('RS-18 確かめたあとで消されていたら NOT_FOUND（#57）', async () => {
      repo.findById.mockResolvedValue(review());
      repo.changeStatusFrom.mockResolvedValue(null);
      expect(await codeOf(service.changeStatus(1n, 10n, 'FINISHED'))).toBe('NOT_FOUND');
    });
  });

  describe('読了の日時の決め方', () => {
    it.each([
      ['読書中 → 読了', 'READING', null, 'FINISHED', NOW],
      ['読了 → 読了（修正で読了のまま）', 'FINISHED', FINISHED_BEFORE, 'FINISHED', FINISHED_BEFORE],
      ['読了 → 読書中', 'FINISHED', FINISHED_BEFORE, 'READING', null],
      ['読書中 → 読書中', 'READING', null, 'READING', null],
    ] as const)('RS-16 %s', (_label, status, finishedAt, next, expected) => {
      expect(finishedAtFor({ status, finishedAt }, next, NOW)).toEqual(expected);
    });
  });

  describe('削除', () => {
    it('RS-17 自分のレビューは、書いた人を条件にして消す。他人のもの・ないもの・消せなかったものは NOT_FOUND', async () => {
      repo.findById.mockResolvedValue(review());
      await service.delete(1n, 10n);
      expect(repo.deleteOwn).toHaveBeenCalledWith(10n, 1n);
      expect(photos.remove).not.toHaveBeenCalled();
      repo.deleteOwn.mockResolvedValue(false);
      expect(await codeOf(service.delete(1n, 10n))).toBe('NOT_FOUND');
      repo.findById.mockResolvedValue(review({ userId: 2n }));
      expect(await codeOf(service.delete(1n, 10n))).toBe('NOT_FOUND');
      repo.findById.mockResolvedValue(null);
      expect(await codeOf(service.delete(1n, 10n))).toBe('NOT_FOUND');
      expect(repo.deleteOwn).toHaveBeenCalledTimes(2);
    });

    it('RS-27 写真のあるレビューは、データベースから消したあとで写真を消す。消せなかったときは写真を消さない', async () => {
      repo.findById.mockResolvedValue(review({ imageKey: OLD_KEY }));
      await service.delete(1n, 10n);
      expect(photos.remove).toHaveBeenCalledWith(OLD_KEY);
      expect(repo.deleteOwn.mock.invocationCallOrder[0]).toBeLessThan(photos.remove.mock.invocationCallOrder[0] ?? 0);
      photos.remove.mockClear();
      repo.deleteOwn.mockResolvedValue(false);
      expect(await codeOf(service.delete(1n, 10n))).toBe('NOT_FOUND');
      expect(photos.remove).not.toHaveBeenCalled();
    });
  });
});
