import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from './auth/auth.module.js';
import { CommonModule } from './common/common.module.js';
import { FollowsModule } from './follows/follows.module.js';
import { HealthModule } from './health/health.module.js';
import { HelpfulsModule } from './helpfuls/helpfuls.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { ProfilesModule } from './profiles/profiles.module.js';
import { RepliesModule } from './replies/replies.module.js';
import { ReviewsModule } from './reviews/reviews.module.js';

@Module({
  imports: [
    // 接続情報などは、リポジトリの一番上の .env から読む。AWS では .env がなく、環境変数を使う。
    // 環境変数と .env の両方にあるときは、環境変数が勝つ（テストは、これで使い捨ての MySQL につなぐ）
    ConfigModule.forRoot({ isGlobal: true, envFilePath: '../.env' }),
    // CommonModule を AuthModule より先に読み込む（送り元の確認 → ログインの確認、の順にガードが動くように）
    CommonModule,
    PrismaModule,
    AuthModule,
    HealthModule,
    ReviewsModule,
    HelpfulsModule,
    RepliesModule,
    FollowsModule,
    ProfilesModule,
  ],
})
export class AppModule {}
