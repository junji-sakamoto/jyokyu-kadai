import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { PrismaClient } from '../generated/prisma/client.js';

/**
 * データベース（MySQL）とやり取りする部品。ほかの部品は、これを DI で受け取って使う。
 * Prisma 7 では、つなぎ方（ドライバーアダプター）を自分で渡す。MySQL には MariaDB のドライバーを使う。
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor(config: ConfigService) {
    super({
      adapter: new PrismaMariaDb({
        host: config.get<string>('DB_HOST', '127.0.0.1'),
        port: Number(config.get<string>('DB_PORT', '3306')),
        user: config.getOrThrow<string>('MYSQL_USER'),
        password: config.getOrThrow<string>('MYSQL_PASSWORD'),
        database: config.getOrThrow<string>('MYSQL_DATABASE'),
        connectionLimit: 5,
        // MySQL 8 の標準の認証（caching_sha2_password）で、暗号化しない接続のときに要る。
        // 開発用のパソコンの中だけの接続に使う。AWS では TLS でつなぐ（段階6で見直す）
        allowPublicKeyRetrieval: true,
      }),
    });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
