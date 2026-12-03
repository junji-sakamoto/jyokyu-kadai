import type { INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';

/**
 * アプリの組み立て（main.ts と、窓口のテストの両方で使う。テストを本番と同じ形で動かすため）。
 * - 窓口の URL の先頭に /api を付ける。AWS では CloudFront が /api/* をサーバーへ振り分ける（中級と同じ形）
 * - /health だけは /api の外に置く（ALB がサーバーの調子を確かめるのに使うため。docs/機能定義書/01_新規登録とログイン.md 2章）
 * - ログインの Cookie を読めるようにする（#30）
 */
export function configureApp(app: INestApplication): void {
  app.setGlobalPrefix('api', { exclude: ['health'] });
  app.use(cookieParser());
}
