import { AppException } from '../errors/app.exception.js';

/** BIGINT UNSIGNED の一番大きな値 */
const MAX_ID = 18_446_744_073_709_551_615n;

/**
 * URL の ID（レビュー、返信）を読む。数字でない、大きすぎる ID は、ないものと同じく 404 にする。
 * もとは reviews.controller.ts の parseReviewId。返信でも使うので、ここへ移した（#59）
 */
export function parseId(text: string): bigint {
  if (/^\d{1,20}$/.test(text)) {
    const id = BigInt(text);
    if (id >= 1n && id <= MAX_ID) return id;
  }
  throw new AppException('NOT_FOUND');
}
