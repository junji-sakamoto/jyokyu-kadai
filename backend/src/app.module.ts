import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { CommonModule } from './common/common.module.js';
import { HealthModule } from './health/health.module.js';
import { PrismaModule } from './prisma/prisma.module.js';

@Module({
  imports: [
    // 接続情報などは、リポジトリの一番上の .env から読む。AWS では .env がなく、環境変数を使う。
    // 環境変数と .env の両方にあるときは、環境変数が勝つ（テストは、これで使い捨ての MySQL につなぐ）
    ConfigModule.forRoot({ isGlobal: true, envFilePath: '../.env' }),
    CommonModule,
    PrismaModule,
    HealthModule,
  ],
})
export class AppModule {}
