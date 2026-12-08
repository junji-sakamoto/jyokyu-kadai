import type { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../src/prisma/prisma.service.js';

/** テストで空にする表（子の表から順に。表の名前は決まったものだけを使う） */
const TABLES = ['follows', 'helpfuls', 'replies', 'reviews', 'refresh_tokens', 'users'] as const;

/**
 * リポジトリのテスト用に、使い捨ての MySQL（global-setup.ts）につなぐ PrismaService を作る。
 * 接続情報は、global-setup.ts が入れた環境変数から読む。
 */
export function createTestPrisma(): PrismaService {
  const config = {
    get: (key: string, fallback?: string) => process.env[key] ?? fallback,
    getOrThrow: (key: string) => {
      const value = process.env[key];
      if (value === undefined) throw new Error(`${key} がありません（test/support/global-setup.ts）`);
      return value;
    },
  } as unknown as ConfigService;
  return new PrismaService(config);
}

/**
 * テストどうしが影響し合わないように、表を空にする（docs/テスト設計/00_方針.md 1.1）。
 * 子の表から順に DELETE で消す。外部キーの確かめを止める（SET FOREIGN_KEY_CHECKS = 0）やり方は使わない：
 * その設定は1つの接続の中だけで効くが、Prisma は命令ごとに別の接続を使うことがあり、TRUNCATE が外部キーで失敗した（#30）
 */
export async function resetDatabase(prisma: PrismaService): Promise<void> {
  for (const table of TABLES) {
    await prisma.$executeRawUnsafe(`DELETE FROM \`${table}\``);
  }
}
