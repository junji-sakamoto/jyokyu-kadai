import { Prisma } from '../../generated/prisma/client.js';

/** MariaDB のドライバーの、つながらないときのエラー番号（45028 = 接続が取れない、45012 = 接続の時間切れ、45009 = 接続が閉じている） */
const DRIVER_UNAVAILABLE_CODES = new Set([45028, 45012, 45009]);
/** Prisma の、データベースにつながらないときのエラー番号 */
const PRISMA_UNAVAILABLE_CODES = new Set(['P1001', 'P1002', 'P1008', 'P1017', 'P2024']);
const NETWORK_ERRORS = /ECONNREFUSED|ETIMEDOUT|ECONNRESET|ENOTFOUND|EHOSTUNREACH/;

interface DriverAdapterCause {
  code?: unknown;
  cause?: unknown;
}

/**
 * データベースにつながらないために起きたエラーかを見分ける（そのときは 503 を返す）。
 *
 * Prisma 7（MariaDB のつなぎ方）では、MySQL が止まっていると、P1001 などではなく
 * P2010 などの中に、ドライバーのエラー（45028）と原因（ECONNREFUSED）が入って届く（#28 で MySQL を止めて確かめた）。
 */
export function isDatabaseUnavailable(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientInitializationError) return true;
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  if (PRISMA_UNAVAILABLE_CODES.has(error.code)) return true;
  const cause = (error.meta?.driverAdapterError as { cause?: DriverAdapterCause } | undefined)?.cause;
  if (!cause) return false;
  if (typeof cause.code === 'number' && DRIVER_UNAVAILABLE_CODES.has(cause.code)) return true;
  // 原因は文字で届く（例：'connect ECONNREFUSED 127.0.0.1:3306'）。文字でなければ、ネットワークのエラーとはみなさない
  return typeof cause.cause === 'string' && NETWORK_ERRORS.test(cause.cause);
}
