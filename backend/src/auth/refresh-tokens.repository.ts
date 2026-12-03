import { Injectable } from '@nestjs/common';
import type { RefreshToken } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

export interface CreateRefreshTokenInput {
  userId: bigint;
  tokenHash: string;
  familyId: string;
  expiresAt: Date;
}

/**
 * refresh_tokens の読み書き（docs/データ設計.md 2.7）。トークンそのものではなく、SHA-256 のハッシュで扱う。
 */
@Injectable()
export class RefreshTokensRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(input: CreateRefreshTokenInput): Promise<RefreshToken> {
    return this.prisma.refreshToken.create({ data: input });
  }

  findByHash(tokenHash: string): Promise<RefreshToken | null> {
    return this.prisma.refreshToken.findUnique({ where: { tokenHash } });
  }

  /**
   * 未使用のトークンを「使用済み」にする。変わったら true。
   * 「used_at が空のものだけ」を1つの UPDATE で変えるので、同時に2回使われても、成功するのは1回だけ（機能定義書 01 4.3）。
   */
  async markUsed(id: bigint, usedAt: Date): Promise<boolean> {
    const result = await this.prisma.refreshToken.updateMany({ where: { id, usedAt: null }, data: { usedAt } });
    return result.count === 1;
  }

  /** 1回のログインで始まったトークンを、すべて消す（ログアウト、使い回しを見抜いたとき） */
  async deleteFamily(familyId: string): Promise<void> {
    await this.prisma.refreshToken.deleteMany({ where: { familyId } });
  }

  /**
   * その人の、期限が切れたトークンを消す（行がたまり続けないように。#38）。
   * 使用済みでも期限内の行は残す（使い回しを見抜くのに使うため。機能定義書 01 4.3）
   */
  async deleteExpired(userId: bigint, now: Date): Promise<void> {
    await this.prisma.refreshToken.deleteMany({ where: { userId, expiresAt: { lte: now } } });
  }
}
