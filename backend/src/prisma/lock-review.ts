import type { Prisma } from '../generated/prisma/client.js';

/**
 * トランザクションの中で、レビューの行を先にロックする（SELECT … FOR UPDATE）。ないときは false。
 *
 * 返信や参考になったの行を足すと、MySQL は外部キーの確かめのため、親のレビューの行に「共有のロック」をかける。
 * そのあとで数（reply_count など）を足そうとすると「排他のロック」が要るので、同時に2つ届くと互いに待ち合い、
 * デッドロックになる（#59 のテストで起きた）。いつも「レビュー → 子の行」の順にロックを取って防ぐ（データ設計 4.2）
 */
export async function lockReview(tx: Prisma.TransactionClient, reviewId: bigint): Promise<boolean> {
  const rows = await tx.$queryRaw<{ id: bigint }[]>`SELECT id FROM reviews WHERE id = ${reviewId} FOR UPDATE`;
  return rows.length > 0;
}
