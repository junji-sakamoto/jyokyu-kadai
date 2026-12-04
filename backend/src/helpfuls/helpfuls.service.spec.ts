/**
 * HelpfulsService の単体テスト（docs/テスト設計/02_サービス.md HS-01〜05）。
 * リポジトリをまね（vi.fn()）にして、分かれ道をすべて通す。
 */
import { AppException } from '../common/errors/app.exception.js';
import type { ReviewsRepository } from '../reviews/reviews.repository.js';
import type { HelpfulsRepository } from './helpfuls.repository.js';
import { HelpfulsService } from './helpfuls.service.js';

const AUTHOR = 1n;
const READER = 2n;

async function codeOf(promise: Promise<unknown>) {
  const error = await promise.catch((e: unknown) => e);
  expect(error).toBeInstanceOf(AppException);
  return (error as AppException).code;
}

describe('HelpfulsService', () => {
  let helpfuls: { add: ReturnType<typeof vi.fn>; remove: ReturnType<typeof vi.fn> };
  let reviews: { findById: ReturnType<typeof vi.fn> };
  let service: HelpfulsService;

  beforeEach(() => {
    helpfuls = { add: vi.fn().mockResolvedValue(4), remove: vi.fn().mockResolvedValue(3) };
    reviews = { findById: vi.fn().mockResolvedValue({ id: 10n, userId: AUTHOR }) };
    service = new HelpfulsService(helpfuls as unknown as HelpfulsRepository, reviews as unknown as ReviewsRepository);
  });

  it('HS-01 ほかの人のレビューに付けると、新しい数と helpfulByMe: true を返す', async () => {
    expect(await service.mark(READER, 10n)).toEqual({ helpfulCount: 4, helpfulByMe: true });
    expect(helpfuls.add).toHaveBeenCalledWith(READER, 10n);
  });

  it('HS-02 自分のレビューには付けられない（SELF_ACTION）。何も書かない', async () => {
    expect(await codeOf(service.mark(AUTHOR, 10n))).toBe('SELF_ACTION');
    expect(helpfuls.add).not.toHaveBeenCalled();
  });

  it('HS-03 ないレビューは NOT_FOUND。確かめたあとで消されていても NOT_FOUND', async () => {
    reviews.findById.mockResolvedValueOnce(null);
    expect(await codeOf(service.mark(READER, 10n))).toBe('NOT_FOUND');
    expect(helpfuls.add).not.toHaveBeenCalled();
    helpfuls.add.mockResolvedValueOnce(null);
    expect(await codeOf(service.mark(READER, 10n))).toBe('NOT_FOUND');
  });

  it('HS-04 取り消すと、新しい数と helpfulByMe: false を返す（付けていなくても同じ）', async () => {
    expect(await service.unmark(READER, 10n)).toEqual({ helpfulCount: 3, helpfulByMe: false });
    expect(helpfuls.remove).toHaveBeenCalledWith(READER, 10n);
  });

  it('HS-05 ないレビューの取り消しは NOT_FOUND', async () => {
    helpfuls.remove.mockResolvedValueOnce(null);
    expect(await codeOf(service.unmark(READER, 10n))).toBe('NOT_FOUND');
  });
});
