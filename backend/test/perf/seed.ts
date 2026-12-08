import bcrypt from 'bcryptjs';
import type { PrismaService } from '../../src/prisma/prisma.service.js';

/**
 * 性能の確かめ（docs/テスト設計/07_性能.md）に使う見本のデータ。
 * 量は非機能要件 2章：ユーザー50人、レビュー1万件、参考になった5万件、返信2万件。フォローは1人あたり10〜20人。
 * 乱数の種を決めているので、何度作っても同じデータになる。
 */
export const PERF_VOLUME = { users: 50, reviews: 10_000, helpfuls: 50_000, replies: 20_000 } as const;

/** 見本のユーザーのパスワード（全員同じ。見本のデータだけで使う） */
export const PERF_PASSWORD = 'perf-password-1';

/** 見本のユーザーの @ID（perf01〜perf50） */
export const perfUsername = (index: number): string => `perf${String(index + 1).padStart(2, '0')}`;

/** 投稿日時は、この日までの1年に散らばらせる */
const END = Date.UTC(2026, 11, 1);
const DAY = 24 * 60 * 60 * 1000;
const YEAR = 365 * DAY;

/** 一度に入れる行の数 */
const BATCH = 1000;

/** 種を決めた乱数（mulberry32）。0 以上 1 未満 */
function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function inBatches<T>(rows: T[], insert: (batch: T[]) => Promise<unknown>): Promise<void> {
  for (let start = 0; start < rows.length; start += BATCH) {
    await insert(rows.slice(start, start + BATCH));
  }
}

/** 空のデータベースに見本のデータを入れる */
export async function seedPerfData(prisma: PrismaService): Promise<void> {
  const random = seededRandom(20261208);
  const pick = (n: number) => Math.floor(random() * n);
  const dateIn = (from: number, to: number) => new Date(from + Math.floor(random() * (to - from)));

  // ユーザー。bcrypt は遅いので、ハッシュは1回だけ作って全員で使う
  const passwordHash = await bcrypt.hash(PERF_PASSWORD, 10);
  await prisma.user.createMany({
    data: Array.from({ length: PERF_VOLUME.users }, (_, i) => ({
      email: `${perfUsername(i)}@example.com`,
      passwordHash,
      username: perfUsername(i),
      displayName: `見本の読者${i + 1}`,
      bio: i % 3 === 0 ? null : '小説と技術書を読みます。読んだ本の感想を少しずつ書いています。',
      createdAt: new Date(END - YEAR - DAY),
    })),
  });
  const userIds = (await prisma.user.findMany({ select: { id: true }, orderBy: { id: 'asc' } })).map((u) => u.id);
  const userIndex = new Map(userIds.map((id, i) => [id, i]));

  // フォロー：1人あたり10〜20人（自分はフォローしない）
  const follows: { followerId: bigint; followeeId: bigint; createdAt: Date }[] = [];
  for (const followerId of userIds) {
    const count = 10 + pick(11);
    const chosen = new Set<bigint>();
    while (chosen.size < count) {
      const followeeId = userIds[pick(userIds.length)] as bigint;
      if (followeeId !== followerId) chosen.add(followeeId);
    }
    for (const followeeId of chosen) follows.push({ followerId, followeeId, createdAt: dateIn(END - YEAR, END) });
  }
  await inBatches(follows, (data) => prisma.follow.createMany({ data }));

  // レビュー：書いた人と投稿日時を先に決める（参考になったと返信の数を、入れる前に数えるため）
  const reviews = Array.from({ length: PERF_VOLUME.reviews }, (_, i) => {
    const createdAt = dateIn(END - YEAR, END);
    const finished = random() < 0.5;
    return {
      userId: userIds[pick(userIds.length)] as bigint,
      bookTitle: `見本の本 ${i + 1}`,
      author: i % 4 === 0 ? null : `著者${(i % 300) + 1}`,
      rating: 1 + pick(5),
      status: finished ? ('FINISHED' as const) : ('READING' as const),
      body: '物語の後半で登場人物の関係が大きく変わり、最初に読んだときとは違う印象が残りました。'.repeat(1 + pick(3)),
      // 読了の日時は投稿日時より後（CHECK 制約。データ設計 2.3）
      finishedAt: finished ? new Date(createdAt.getTime() + pick(30 * DAY)) : null,
      createdAt,
      helpfulCount: 0,
      replyCount: 0,
    };
  });

  // 参考になった：人とレビューの組は重ならない。自分のレビューには付けない（機能定義書 03）
  const helpfulPairs = new Set<string>();
  const helpfuls: { userIndex: number; reviewIndex: number; createdAt: Date }[] = [];
  while (helpfuls.length < PERF_VOLUME.helpfuls) {
    const reviewIndex = pick(reviews.length);
    const user = pick(userIds.length);
    const review = reviews[reviewIndex] as (typeof reviews)[number];
    if (userIndex.get(review.userId) === user || helpfulPairs.has(`${user}:${reviewIndex}`)) continue;
    helpfulPairs.add(`${user}:${reviewIndex}`);
    review.helpfulCount += 1;
    helpfuls.push({ userIndex: user, reviewIndex, createdAt: dateIn(review.createdAt.getTime(), END + DAY) });
  }

  // 返信
  const replies = Array.from({ length: PERF_VOLUME.replies }, () => {
    const reviewIndex = pick(reviews.length);
    const review = reviews[reviewIndex] as (typeof reviews)[number];
    review.replyCount += 1;
    return { reviewIndex, userIndex: pick(userIds.length), createdAt: dateIn(review.createdAt.getTime(), END + DAY) };
  });

  // 1つの文で入れた行の ID は、並べた順に増える。1000行ずつ順に入れるので、ID の小さい順が作った順になる
  await inBatches(reviews, (data) => prisma.review.createMany({ data }));
  const reviewIds = (await prisma.review.findMany({ select: { id: true }, orderBy: { id: 'asc' } })).map((r) => r.id);
  const reviewId = (index: number) => reviewIds[index] as bigint;
  const userId = (index: number) => userIds[index] as bigint;

  await inBatches(helpfuls, (batch) =>
    prisma.helpful.createMany({
      data: batch.map((h) => ({ userId: userId(h.userIndex), reviewId: reviewId(h.reviewIndex), createdAt: h.createdAt })),
    }),
  );
  await inBatches(replies, (batch) =>
    prisma.reply.createMany({
      data: batch.map((r) => ({
        reviewId: reviewId(r.reviewIndex),
        userId: userId(r.userIndex),
        body: 'わたしも同じところで驚きました。',
        createdAt: r.createdAt,
      })),
    }),
  );
}
