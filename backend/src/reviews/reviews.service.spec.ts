/**
 * ReviewsService の単体テスト（docs/テスト設計/02_サービス.md RS-01〜18）。
 * リポジトリをまね（vi.fn()）にして、分かれ道をすべて通す。
 */
import { AppException } from '../common/errors/app.exception.js';
import type { ReviewInputDto } from './dto/review-input.dto.js';
import { decodeCursor, encodeCursor } from './review-cursor.js';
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
    findById: ReturnType<typeof vi.fn>;
    findForViewer: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    changeStatusFrom: ReturnType<typeof vi.fn>;
    deleteOwn: ReturnType<typeof vi.fn>;
  };
  let service: ReviewsService;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    repo = {
      findPage: vi.fn(),
      findById: vi.fn(),
      findForViewer: vi.fn(),
      create: vi.fn().mockResolvedValue(review()),
      update: vi.fn().mockResolvedValue(review()),
      changeStatusFrom: vi.fn().mockResolvedValue(review()),
      deleteOwn: vi.fn().mockResolvedValue(true),
    };
    service = new ReviewsService(repo as unknown as ReviewsRepository);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('タイムライン', () => {
    it('RS-01 初めは続きの印なしで、1件多く（21件）頼む', async () => {
      repo.findPage.mockResolvedValue([]);
      await service.list(VIEWER);
      expect(repo.findPage).toHaveBeenCalledWith(null, PAGE_SIZE + 1, VIEWER);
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
      expect(repo.findPage).toHaveBeenCalledWith(cursor, PAGE_SIZE + 1, VIEWER);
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
        { bookTitle: '星の王子さま', author: null, rating: 4, status: 'READING', body: '感想', finishedAt: null },
        NOW,
      );
    });

    it('RS-08 読了で投稿すると、読了の日時を投稿した日時と同じにする', async () => {
      await service.create(1n, input({ status: 'FINISHED' }));
      expect(repo.create).toHaveBeenCalledWith(1n, expect.objectContaining({ status: 'FINISHED', finishedAt: NOW }), NOW);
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
    it('RS-17 自分のレビューは、書いた人を条件にして消す。消せなければ NOT_FOUND', async () => {
      await service.delete(1n, 10n);
      expect(repo.deleteOwn).toHaveBeenCalledWith(10n, 1n);
      repo.deleteOwn.mockResolvedValue(false);
      expect(await codeOf(service.delete(1n, 10n))).toBe('NOT_FOUND');
    });
  });
});
