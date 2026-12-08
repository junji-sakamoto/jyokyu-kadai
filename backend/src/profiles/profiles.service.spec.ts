/**
 * ProfilesService の単体テスト（docs/テスト設計/02_サービス.md US-01〜05）。
 * リポジトリとレビューのサービスをまね（vi.fn()）にして、分かれ道をすべて通す。
 */
import { AppException } from '../common/errors/app.exception.js';
import type { FollowsRepository } from '../follows/follows.repository.js';
import type { User } from '../generated/prisma/client.js';
import type { ReviewsRepository } from '../reviews/reviews.repository.js';
import type { ReviewsService } from '../reviews/reviews.service.js';
import type { UsersRepository } from '../users/users.repository.js';
import { ProfilesService } from './profiles.service.js';

const ME = 1n;

const user = (over: Partial<User> = {}): User => ({
  id: 2n,
  email: 'suzuki@example.com',
  passwordHash: 'x',
  username: 'suzuki',
  displayName: '鈴木花子',
  bio: null,
  createdAt: new Date('2026-10-29T00:00:00.000Z'),
  updatedAt: new Date('2026-10-29T00:00:00.000Z'),
  ...over,
});

async function codeOf(promise: Promise<unknown>) {
  const error = await promise.catch((e: unknown) => e);
  expect(error).toBeInstanceOf(AppException);
  return (error as AppException).code;
}

describe('ProfilesService', () => {
  let users: { findByUsername: ReturnType<typeof vi.fn>; updateProfile: ReturnType<typeof vi.fn> };
  let follows: { countsOf: ReturnType<typeof vi.fn>; relationsOf: ReturnType<typeof vi.fn> };
  let reviewsRepository: { countShelves: ReturnType<typeof vi.fn> };
  let reviews: { shelf: ReturnType<typeof vi.fn> };
  let service: ProfilesService;

  beforeEach(() => {
    users = { findByUsername: vi.fn().mockResolvedValue(user()), updateProfile: vi.fn().mockResolvedValue(user({ id: ME })) };
    follows = {
      countsOf: vi.fn().mockResolvedValue({ followingCount: 2, followerCount: 3 }),
      relationsOf: vi.fn().mockResolvedValue({ followedByMe: new Set([2n]), followsMe: new Set([2n]) }),
    };
    reviewsRepository = { countShelves: vi.fn().mockResolvedValue({ readingCount: 4, finishedCount: 12 }) };
    reviews = { shelf: vi.fn().mockResolvedValue({ items: [], nextCursor: null }) };
    service = new ProfilesService(
      users as unknown as UsersRepository,
      follows as unknown as FollowsRepository,
      reviewsRepository as unknown as ReviewsRepository,
      reviews as unknown as ReviewsService,
    );
  });

  it('US-01 ほかの人のプロフィールは、数とつながり（followedByMe・followsMe）を付けて返す', async () => {
    const profile = await service.get(ME, 'Suzuki');
    expect(users.findByUsername).toHaveBeenCalledWith('Suzuki');
    expect(profile.facts).toEqual({
      followingCount: 2,
      followerCount: 3,
      readingCount: 4,
      finishedCount: 12,
      followedByMe: true,
      followsMe: true,
    });
    expect(follows.relationsOf).toHaveBeenCalledWith(ME, [2n]);
  });

  it('US-02 自分のプロフィールでは、つながりを調べず、followedByMe と followsMe は false', async () => {
    users.findByUsername.mockResolvedValue(user({ id: ME }));
    follows.relationsOf.mockResolvedValue({ followedByMe: new Set(), followsMe: new Set() });
    const profile = await service.get(ME, 'me');
    expect(follows.relationsOf).toHaveBeenCalledWith(ME, []);
    expect(profile.facts).toMatchObject({ followedByMe: false, followsMe: false });
  });

  it('US-03 いない @ID のプロフィールと本棚は NOT_FOUND', async () => {
    users.findByUsername.mockResolvedValue(null);
    expect(await codeOf(service.get(ME, 'nobody'))).toBe('NOT_FOUND');
    expect(await codeOf(service.shelf(ME, 'nobody', 'reading'))).toBe('NOT_FOUND');
    expect(reviews.shelf).not.toHaveBeenCalled();
  });

  it('US-04 本棚は、持ち主の ID とタブと続きの印を、レビューのサービスに渡す', async () => {
    await service.shelf(ME, 'suzuki', 'finished', 'cursor');
    expect(reviews.shelf).toHaveBeenCalledWith(ME, 2n, 'finished', 'cursor');
  });

  it('US-05 編集は、ログインしている人の表示名と自己紹介を書き、直したプロフィールを返す。自己紹介を送らなければ null', async () => {
    follows.relationsOf.mockResolvedValue({ followedByMe: new Set(), followsMe: new Set() });
    const profile = await service.update(ME, { displayName: '山田太郎', bio: '技術書' });
    expect(users.updateProfile).toHaveBeenCalledWith(ME, { displayName: '山田太郎', bio: '技術書' });
    expect(profile.user.id).toBe(ME);
    expect(profile.facts).toMatchObject({ followingCount: 2, followedByMe: false, followsMe: false });
    await service.update(ME, { displayName: '山田太郎' });
    expect(users.updateProfile).toHaveBeenLastCalledWith(ME, { displayName: '山田太郎', bio: null });
  });
});
