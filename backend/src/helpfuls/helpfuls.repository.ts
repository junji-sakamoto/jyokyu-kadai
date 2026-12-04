import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { lockReview } from '../prisma/lock-review.js';
import { PrismaService } from '../prisma/prisma.service.js';

/**
 * helpfuls の読み書きと、reviews.helpful_count の足し引き（docs/データ設計.md 2.5、4.2）。
 * - 1行の追加（削除）と数の足し引きを、1つのトランザクションで行う。初めにレビューの行をロックする（lock-review.ts）
 * - 数は「読んで足して書く」のではなく、helpful_count + 1 のように1つの文で足す
 * 自分のレビューかどうかの確かめは、サービスで行う
 */
@Injectable()
export class HelpfulsRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 付ける。新しく付いたときだけ数を1足す。すでに付けていたら何もしない（何度送っても結果が同じ）。
   * 今の数を返す。レビューがないときは null
   */
  add(userId: bigint, reviewId: bigint): Promise<number | null> {
    return this.prisma.$transaction(async (tx) => {
      if (!(await lockReview(tx, reviewId))) return null;
      // skipDuplicates：MySQL の INSERT IGNORE。すでに付けていたら（主キーの重なり）、足さずに0件になる
      const { count } = await tx.helpful.createMany({ data: [{ userId, reviewId }], skipDuplicates: true });
      return this.countAfter(tx, reviewId, count > 0 ? { increment: 1 } : null);
    });
  }

  /** 取り消す。消せたときだけ数を1減らす（0 より少なくならない）。今の数を返す。レビューがないときは null */
  remove(userId: bigint, reviewId: bigint): Promise<number | null> {
    return this.prisma.$transaction(async (tx) => {
      if (!(await lockReview(tx, reviewId))) return null;
      const { count } = await tx.helpful.deleteMany({ where: { userId, reviewId } });
      return this.countAfter(tx, reviewId, count > 0 ? { decrement: 1 } : null);
    });
  }

  /** 数を足し引きして（change が null なら変えずに）、今の数を返す */
  private async countAfter(
    tx: Prisma.TransactionClient,
    reviewId: bigint,
    change: { increment: 1 } | { decrement: 1 } | null,
  ): Promise<number> {
    const review = change
      ? await tx.review.update({ where: { id: reviewId }, data: { helpfulCount: change }, select: { helpfulCount: true } })
      : await tx.review.findUniqueOrThrow({ where: { id: reviewId }, select: { helpfulCount: true } });
    return review.helpfulCount;
  }
}
