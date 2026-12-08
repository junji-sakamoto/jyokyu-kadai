import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { PrismaClient } from '../generated/prisma/client.js';
import { connectionOptions } from './connection-options.js';

/**
 * データベース（MySQL）とやり取りする部品。ほかの部品は、これを DI で受け取って使う。
 * Prisma 7 では、つなぎ方（ドライバーアダプター）を自分で渡す。MySQL には MariaDB のドライバーを使う。
 * 接続の設定（AWS では TLS）は connection-options.ts で組み立てる。
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor(config: ConfigService) {
    super({ adapter: new PrismaMariaDb(connectionOptions(config)) });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
