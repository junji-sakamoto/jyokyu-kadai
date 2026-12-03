# サーバー（NestJS）

読書記録 SNS のサーバー。NestJS 12、Prisma 7、MySQL 8.4 で作る（[技術スタック](../docs/技術スタック.md)）。

## 動かし方

先に、リポジトリの一番上で `docker compose up -d --wait` を実行し、MySQL を起動しておく。接続情報は、一番上の `.env` から読む。

```powershell
npm install          # Prisma のコード（src/generated/prisma）も作る
npm run start:dev    # http://localhost:3000 で起動する（変更すると自動で起動し直す）
```

`http://localhost:3000/health` で、サーバーとデータベースが動いているかを確かめられる（動いていれば 200、データベースにつながらなければ 503）。

## コマンド

| コマンド | すること |
| --- | --- |
| `npm run check` | Oxlint（警告も失敗にする）と型のチェック |
| `npm test` | 単体テスト（Vitest） |
| `npm run test:e2e` | 窓口のテスト（Vitest と Supertest）。使い捨ての MySQL を Testcontainers で立ち上げてから流す（Docker Desktop を起動しておく。ふだんの MySQL には触らない） |
| `npm run build` | `dist` に組み立てる |
| `npm run db:migrate` | `prisma/schema.prisma` の変更から SQL を作り、データベースに当てる |
| `npm run db:studio` | ブラウザでデータベースの中身を見る |

## フォルダ

| 場所 | 中身 |
| --- | --- |
| `src/main.ts` | 起動の入り口（番地 3000） |
| `src/app.module.ts` | いちばん上のモジュール。設定（`.env`）、Prisma、ヘルスチェックを読み込む |
| `src/prisma/` | データベースとやり取りする `PrismaService` |
| `src/health/` | `/health` の窓口 |
| `prisma/schema.prisma` | テーブルの形 |
| `prisma7.config.ts` | Prisma の道具の設定（接続先） |
| `test/` | 窓口のテスト（e2e） |
