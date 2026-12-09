# サーバー（NestJS）

読書記録 SNS のサーバー。NestJS 12、Prisma 7、MySQL 8.4 で作る（[技術スタック](../docs/技術スタック.md)）。

## 動かし方

先に、リポジトリの一番上で `docker compose up -d --wait` を実行し、MySQL を起動しておく。接続情報は、一番上の `.env` から読む。

```powershell
npm install          # Prisma のコード（src/generated/prisma）も作る
npm run start:dev    # http://localhost:3000 で起動する（変更すると自動で起動し直す）
```

`http://localhost:3000/health` で、サーバーとデータベースが動いているかを確かめられる（動いていれば 200、データベースにつながらなければ 503）。

はじめて動かすときは、`.env` に `JWT_SECRET` を足し（`.env.example` に作り方がある）、`npm run db:migrate` でテーブルを作る。

窓口は、すべて `/api` で始まる（`/health` だけは外）。手元では、API 仕様書の画面（Swagger UI）を `http://localhost:3000/api/docs` で開ける。窓口の一覧と、送るもの・返すものの形が見られ、その場で頼みを送れる（データを変える頼みには、送り元〈Origin〉の確認があるので、画面から送る）。

## コマンド

| コマンド | すること |
| --- | --- |
| `npm run check` | Oxlint（警告も失敗にする）と型のチェック |
| `npm test` | 単体テスト（Vitest） |
| `npm run test:e2e` | 窓口のテスト（Vitest と Supertest）。使い捨ての MySQL を Testcontainers で立ち上げてから流す（Docker Desktop を起動しておく。ふだんの MySQL には触らない） |
| `npm run test:perf` | 性能の確かめ。使い捨ての MySQL に見本のデータ（レビュー1万件など）を入れ、一覧の索引（`EXPLAIN`）、N+1、窓口の速さを確かめる（[テスト設計 07](../docs/テスト設計/07_性能.md)。約2分） |
| `npm run build` | `dist` に組み立てる |
| `npm run db:migrate` | `prisma/schema.prisma` の変更から SQL を作り、データベースに当てる |
| `npm run db:studio` | ブラウザでデータベースの中身を見る |
| `npm run demo:seed` | 見本のデータ（ユーザー8人、レビュー22件など）を、窓口を通して入れる。サーバーと画面を起動してから流す。入れ先は `DEMO_BASE_URL`（決めなければ `http://localhost:5173`）。一番上の README の「見本のデータで動かしてみる」 |
| `npm run demo:seed:many` | 続きの読み込みを試せる「たくさん」のデータ（多読家のレビュー50件、読者25人のフォローと返信）を足す |
| `npm run demo:photos` | 見本の写真だけを入れ直す。手元の LocalStack は止めると写真が消えるので、Docker を起動し直したあとに流す（データベースには書かない） |

## フォルダ

| 場所 | 中身 |
| --- | --- |
| `src/main.ts` | 起動の入り口（番地 3000） |
| `src/app.module.ts` | いちばん上のモジュール。設定（`.env`）、Prisma、ヘルスチェックを読み込む |
| `src/prisma/` | データベースとやり取りする `PrismaService`。レビューの行のロック（`lock-review.ts`） |
| `src/common/` | すべての窓口で共通のもの（エラーの形、送り元の確認、入力のチェック） |
| `src/health/` | `/health` の窓口 |
| `src/auth/`、`src/users/` | 新規登録とログイン（段階1） |
| `src/reviews/` | 読書レビューとタイムライン（段階2） |
| `src/helpfuls/`、`src/replies/` | 参考になったと返信（段階3） |
| `src/photos/` | レビューの写真（段階4）。形式を確かめ、位置情報などを取り除いて S3 に置く |
| `src/profiles/`、`src/follows/` | プロフィールと本棚、フォロー（段階5） |
| `prisma/schema.prisma` | テーブルの形 |
| `prisma7.config.ts` | Prisma の道具の設定（接続先） |
| `test/` | 窓口のテスト（e2e）。`test/perf/` は性能の確かめ（見本のデータと、索引・速さのテスト） |
