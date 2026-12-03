import { Prisma } from '../../generated/prisma/client.js';

/** 「重ならない」制約にかかったエラー（Prisma の P2002）か */
export function isUniqueViolation(error: unknown): error is Prisma.PrismaClientKnownRequestError {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

/**
 * 重なりのエラーで、候補のうちどの項目が重なったか。
 * Prisma 7（MariaDB のつなぎ方）では、項目の名前が meta の中（索引の名前 users_email_key など）に入って届くので、
 * meta の中に候補の項目の名前があるかで見分ける（実際の形は users.repository.spec.ts で確かめる）。
 */
export function duplicatedFields<T extends string>(error: Prisma.PrismaClientKnownRequestError, candidates: readonly T[]): T[] {
  const meta = JSON.stringify(error.meta ?? {});
  return candidates.filter((field) => meta.includes(field));
}
