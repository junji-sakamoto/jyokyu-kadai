/**
 * RepliesService の単体テスト（docs/テスト設計/02_サービス.md CS-01〜07）。
 * リポジトリをまね（vi.fn()）にして、分かれ道をすべて通す。
 */
import { AppException } from '../common/errors/app.exception.js';
import { decodeCursor, encodeCursor } from '../common/pagination/keyset-cursor.js';
import type { ReviewsRepository } from '../reviews/reviews.repository.js';
import type { RepliesRepository, ReplyWithUser } from './replies.repository.js';
import { RepliesService, REPLY_PAGE_SIZE } from './replies.service.js';

const reply = (id: bigint): ReplyWithUser => ({
  id,
  reviewId: 10n,
  userId: 2n,
  body: '返信',
  createdAt: new Date('2026-12-04T00:00:00.000Z'),
  user: { id: 2n, username: 'bob', displayName: 'ボブ' },
});

async function codeOf(promise: Promise<unknown>) {
  const error = await promise.catch((e: unknown) => e);
  expect(error).toBeInstanceOf(AppException);
  return (error as AppException).code;
}

describe('RepliesService', () => {
  let replies: { findPage: ReturnType<typeof vi.fn>; create: ReturnType<typeof vi.fn>; deleteOwn: ReturnType<typeof vi.fn> };
  let reviews: { findById: ReturnType<typeof vi.fn> };
  let service: RepliesService;

  beforeEach(() => {
    replies = { findPage: vi.fn().mockResolvedValue([]), create: vi.fn(), deleteOwn: vi.fn() };
    reviews = { findById: vi.fn().mockResolvedValue({ id: 10n }) };
    service = new RepliesService(replies as unknown as RepliesRepository, reviews as unknown as ReviewsRepository);
  });

  describe('一覧', () => {
    it('CS-01 初めは続きの印なしで、1件多く（21件）頼む。20件以下なら続きの印は null', async () => {
      replies.findPage.mockResolvedValue([reply(1n)]);
      expect(await service.list(10n)).toEqual({ items: [reply(1n)], nextCursor: null });
      expect(replies.findPage).toHaveBeenCalledWith(10n, null, REPLY_PAGE_SIZE + 1);
    });

    it('CS-02 21件返ってきたら20件だけを出し、20件目の日時と ID を続きの印にする。印を読んで渡す', async () => {
      replies.findPage.mockResolvedValue(Array.from({ length: 21 }, (_, i) => reply(BigInt(i + 1))));
      const page = await service.list(10n);
      expect(page.items).toHaveLength(20);
      const cursor = decodeCursor(page.nextCursor ?? '');
      expect(cursor.id).toBe(20n);
      await service.list(10n, encodeCursor(cursor));
      expect(replies.findPage).toHaveBeenLastCalledWith(10n, cursor, REPLY_PAGE_SIZE + 1);
    });

    it('CS-03 読めない続きの印は BAD_REQUEST、ないレビューは NOT_FOUND。どちらも一覧を読まない', async () => {
      expect(await codeOf(service.list(10n, '!!!'))).toBe('BAD_REQUEST');
      reviews.findById.mockResolvedValueOnce(null);
      expect(await codeOf(service.list(10n))).toBe('NOT_FOUND');
      expect(replies.findPage).not.toHaveBeenCalled();
    });
  });

  describe('返信する', () => {
    it('CS-04 返信した人はログインしている人。作った返信と新しい返信数を返す', async () => {
      replies.create.mockResolvedValue({ reply: reply(5n), replyCount: 3 });
      expect(await service.create(2n, 10n, '返信')).toEqual({ reply: reply(5n), replyCount: 3 });
      expect(replies.create).toHaveBeenCalledWith(10n, 2n, '返信');
    });

    it('CS-05 レビューがないとき（書いているあいだに消されたとき）は NOT_FOUND', async () => {
      replies.create.mockResolvedValue(null);
      expect(await codeOf(service.create(2n, 10n, '返信'))).toBe('NOT_FOUND');
    });
  });

  describe('消す', () => {
    it('CS-06 自分の返信を消すと、新しい返信数を返す', async () => {
      replies.deleteOwn.mockResolvedValue(0);
      expect(await service.delete(2n, 5n)).toBe(0);
      expect(replies.deleteOwn).toHaveBeenCalledWith(5n, 2n);
    });

    it('CS-07 ほかの人の返信、ない返信は NOT_FOUND', async () => {
      replies.deleteOwn.mockResolvedValue(null);
      expect(await codeOf(service.delete(1n, 5n))).toBe('NOT_FOUND');
    });
  });
});
