import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { lockReview } from '../prisma/lock-review.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { KeysetCursor } from '../common/pagination/keyset-cursor.js';

/** 返信と一緒に読む、返信した人の項目（画面に返す分だけ） */
const WITH_USER = { user: { select: { id: true, username: true, displayName: true } } } as const;

/** 返信した人の付いた返信 */
export type ReplyWithUser = Prisma.ReplyGetPayload<{ include: typeof WITH_USER }>;

/** 返信したあと・消したあとの結果（新しい返信数を一緒に返す） */
export interface CreatedReply {
  reply: ReplyWithUser;
  replyCount: number;
}

/**
 * replies の読み書きと、reviews.reply_count の足し引き（docs/データ設計.md 2.4、4.2）。
 * 1行の追加（削除）と数の足し引きを、1つのトランザクションで、1つの文で行う。初めにレビューの行をロックする（参考になったと同じ。lock-review.ts）
 */
@Injectable()
export class RepliesRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 返信の一覧（キーセット方式。古い順に limit 件まで。データ設計 3章の索引 (review_id, created_at, id) を使う）。
   * 続きの印があれば、その1件より新しいもの：created_at > ? OR (created_at = ? AND id > ?)
   */
  findPage(reviewId: bigint, cursor: KeysetCursor | null, limit: number): Promise<ReplyWithUser[]> {
    return this.prisma.reply.findMany({
      where: {
        reviewId,
        ...(cursor ? { OR: [{ createdAt: { gt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { gt: cursor.id } }] } : {}),
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: limit,
      include: WITH_USER,
    });
  }

  /** 返信して、返信数を1足す。レビューがないとき（書いているあいだに消されたとき）は null */
  create(reviewId: bigint, userId: bigint, body: string): Promise<CreatedReply | null> {
    return this.prisma.$transaction(async (tx) => {
      if (!(await lockReview(tx, reviewId))) return null;
      const reply = await tx.reply.create({ data: { reviewId, userId, body }, include: WITH_USER });
      const { replyCount } = await tx.review.update({
        where: { id: reviewId },
        data: { replyCount: { increment: 1 } },
        select: { replyCount: true },
      });
      return { reply, replyCount };
    });
  }

  /** 返信した人の返信なら消して、返信数を1減らし、新しい返信数を返す。ないか他人のものなら null */
  deleteOwn(id: bigint, userId: bigint): Promise<number | null> {
    return this.prisma.$transaction(async (tx) => {
      const reply = await tx.reply.findFirst({ where: { id, userId }, select: { reviewId: true } });
      if (!reply || !(await lockReview(tx, reply.reviewId))) return null;
      // 同じ返信を消す頼みが同時に2つ届いたら、消せた方だけが数を減らす
      const { count } = await tx.reply.deleteMany({ where: { id, userId } });
      if (count === 0) return null;
      const { replyCount } = await tx.review.update({
        where: { id: reply.reviewId },
        data: { replyCount: { decrement: 1 } },
        select: { replyCount: true },
      });
      return replyCount;
    });
  }
}
