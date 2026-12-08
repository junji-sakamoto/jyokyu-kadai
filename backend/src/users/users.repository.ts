import { Injectable } from '@nestjs/common';
import type { User } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

export interface CreateUserInput {
  email: string;
  passwordHash: string;
  username: string;
  displayName: string;
}

/**
 * users の読み書き（docs/データ設計.md 2.2）。
 * メールアドレスと @ID の比べ方は、表の照合順序（utf8mb4_0900_ai_ci）に任せる。大文字と小文字を区別しない。
 */
@Injectable()
export class UsersRepository {
  constructor(private readonly prisma: PrismaService) {}

  findById(id: bigint): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { id } });
  }

  findByEmail(email: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { email } });
  }

  findByUsername(username: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { username } });
  }

  /** 重なったときは、Prisma の P2002 をそのまま投げる（どの項目かはサービスが見分ける） */
  create(input: CreateUserInput): Promise<User> {
    return this.prisma.user.create({ data: input });
  }

  /** プロフィール（表示名と自己紹介）を変える。updated_at は Prisma が今の日時にする（機能定義書 06 4.3） */
  updateProfile(id: bigint, profile: { displayName: string; bio: string | null }): Promise<User> {
    return this.prisma.user.update({ where: { id }, data: profile });
  }
}
