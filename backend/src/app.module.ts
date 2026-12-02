import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { HealthModule } from './health/health.module.js';
import { PrismaModule } from './prisma/prisma.module.js';

@Module({
  imports: [
    // 接続情報などは、リポジトリの一番上の .env から読む。AWS では .env がなく、環境変数を使う
    ConfigModule.forRoot({ isGlobal: true, envFilePath: '../.env' }),
    PrismaModule,
    HealthModule,
  ],
})
export class AppModule {}
