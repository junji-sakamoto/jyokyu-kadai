# 読書記録 SNS（上級課題）

読んでいる本・読み終えた本のレビューを、星評価と写真を付けて投稿し、読書仲間と共有する SNS。

スクールの上級課題として、中級課題のタイムライン SNS（非公開のリポジトリ）を応用して作る。画面・サーバー・データベースは、中級と別の技術を使う。

| 分類 | 中級 | 上級 |
| --- | --- | --- |
| 画面 | React | Vue 3 |
| サーバー | Spring Boot（Java） | NestJS（TypeScript） |
| データベース | PostgreSQL ＋ MyBatis | MySQL ＋ Prisma |
| インフラ | AWS（CloudFront、S3、ECS Fargate、RDS）、Terraform | 同じ |

## 技術スタック

バージョンは、`package-lock.json`・`compose.yaml`・`backend/Dockerfile`・`infra/` に固定してある値。選んだ理由と、選ばなかったものは [技術スタック](docs/技術スタック.md) に書いてある。

### 画面（`frontend`）

| ライブラリ | バージョン | 役目 |
| --- | --- | --- |
| TypeScript | 6.0.3 | 言語 |
| Vue（Composition API、`<script setup>`） | 3.5.46 | 画面の部品 |
| Vue Router | 5.6.1 | 画面の移動（URL） |
| Pinia | 4.1.0 | 状態の置き場所（ログイン中のユーザー、お知らせ、確かめのダイアログ） |
| Vite、@vitejs/plugin-vue | 8.4.1、6.1.1 | 開発のサーバーと組み立て |
| vue-tsc | 3.3.14 | `.vue` の中も含めた型の検査 |
| vite-plugin-vue-devtools | 8.2.1 | 開発のときだけ使う Vue の調べる道具 |
| npm-run-all2 | 9.1.0 | 型の検査と組み立てを並べて流す |

見た目は CSS（`<style scoped>`）だけで書き、見た目の部品集は使っていない。画面とサーバーのやり取りは、ブラウザの `fetch` を薄く包んだもの（`src/api/client.ts`）。

### サーバー（`backend`）

| ライブラリ | バージョン | 役目 |
| --- | --- | --- |
| Node.js | 26.13.0（LTS） | 実行の環境（コンテナは `node:26.13.0-slim`） |
| TypeScript | 6.0.3 | 言語（ESM） |
| NestJS（@nestjs/common、core、platform-express） | 12.6.3 | 枠組み（コントローラー、サービス、DI、ガード、パイプ）。中で Express 5.3.0 が動く |
| @nestjs/config | 12.1.1 | `.env` と環境変数の読み込み |
| @nestjs/jwt | 12.0.5 | ログインのトークン（JWT）を作る・確かめる |
| bcryptjs | 3.0.3 | パスワードのハッシュ（bcrypt の方式） |
| cookie-parser | 1.4.7 | Cookie（HttpOnly のトークン）を読む |
| class-validator、class-transformer | 0.15.1、0.5.1 | 入力のチェック（ValidationPipe） |
| @nestjs/swagger | 12.1.3 | 窓口の仕様書（OpenAPI、Swagger UI。手元だけ） |
| @nestjs/terminus | 12.2.0 | 動いているかの確かめ（`/health`） |
| sharp | 0.35.6 | 写真の読み直し（位置情報を消す、向きを正す） |
| AWS SDK v3（@aws-sdk/client-s3、s3-request-presigner） | 3.1185.0 | S3 への写真の保存・削除、期限付きの URL |
| rxjs、reflect-metadata | 7.8.2、0.2.2 | NestJS が使う部品 |

### データベース

| もの | バージョン | 役目 |
| --- | --- | --- |
| MySQL | 8.4.13（LTS。手元は Docker の `mysql:8.4.13`、AWS は RDS for MySQL） | データベース（`utf8mb4`、`utf8mb4_0900_ai_ci`） |
| Prisma（prisma、@prisma/client） | 7.10.1 | データベースとのやり取り（型つき）と、テーブルの変更の管理（Prisma Migrate） |
| @prisma/adapter-mariadb（中の mariadb） | 7.10.1（3.5.4） | Prisma から MySQL へのつなぎ（ドライバーアダプター） |

### テストと点検

| ライブラリ | バージョン | 役目 |
| --- | --- | --- |
| Vitest、@vitest/coverage-v8 | サーバー 4.1.12、画面 5.1.2 | 単体テストと、通った行の割合 |
| Supertest | 7.3.2 | サーバーの窓口を呼んで確かめる |
| Testcontainers（testcontainers、@testcontainers/mysql、localstack） | 12.2.2 | テストのたびに Docker で MySQL・LocalStack を立ち上げる |
| @nestjs/testing | 12.6.3 | NestJS の部品を組んでテストする |
| Vue Testing Library、@testing-library/user-event、jest-dom | 8.1.0、14.6.14、8.0.0 | 画面の部品を、利用者と同じように押して確かめる |
| @vue/test-utils | 2.6.0 | Vue Testing Library の土台 |
| jsdom | 30.1.3 | ブラウザを開かずに画面の部品を動かす |
| Playwright（@playwright/test） | 1.65.2 | E2E（Chrome・Edge・Firefox・WebKit で画面を操作） |
| @axe-core/playwright | 4.14.0 | E2E の中でのアクセシビリティの確かめ（WCAG 2.1 A・AA） |
| Oxlint（サーバーは oxlint-tsgolint で型も見る） | 1.96.0（7.0.2009） | コードの点検。警告も失敗にする |
| Prettier | 3.10.1 | サーバーのコードの整え（CI で確かめる） |

### インフラと道具

| もの | バージョン | 役目 |
| --- | --- | --- |
| Docker Desktop、Docker Compose（`compose.yaml`） | — | 手元で MySQL と LocalStack を動かす |
| LocalStack | 4.14.0 | 手元の S3 のまね |
| Terraform | 1.16.6（AWS プロバイダー 6.71.0、random 3.9.1） | AWS の部品を作る・片付ける |
| AWS | — | CloudFront、S3（画面と写真）、ALB、ECS Fargate（Arm、0.5 vCPU・1GB）、RDS for MySQL（`db.t4g.micro`）、Secrets Manager、CloudWatch Logs、Budgets |
| AWS CLI | 2.38 | デプロイと確かめ |
| GitHub Actions | — | プルリクエストごとの点検（`check.yml`）、AWS へのデプロイ（`deploy.yml`。OIDC でつなぐ） |

## 課題の必須機能との対応

| 課題の必須機能 | このアプリ |
| --- | --- |
| 投稿 | 読書レビュー（書籍名、著者、星評価、感想、写真） |
| いいね | 参考になった |
| コメント | レビューへの返信 |
| フォロー | 読書仲間をフォロー |
| 追加要素 | 星評価（1〜5）、読書中・読了のステータスと本棚 |

## 動きと機能（動画）

手元で、見本のデータ（下の「見本のデータで動かしてみる」）を入れて撮った。字幕で操作を説明している（音声はない）。GIF は README の中で動き、MP4 はリンクから開ける。

### 1. 新規登録とログイン

入力の誤りを項目ごとに知らせる → 新規登録 → タイムライン → ログアウト → ログイン（[MP4 で見る](docs/videos/01-auth.mp4)）

![新規登録とログイン](docs/videos/01-auth.gif)

### 2. レビューの投稿・編集・読了・削除

書籍名・著者・ステータス・星・感想・写真を入れて投稿 → 編集（「編集済み」が付く）→ 読了にする → 確かめてから削除（[MP4 で見る](docs/videos/02-review.mp4)）

![レビューの投稿・編集・読了・削除](docs/videos/02-review.gif)

### 3. 参考になったと返信

「フォロー中」タブ → 参考になったを付ける・取り消す → レビューの詳細で返信する（[MP4 で見る](docs/videos/03-social.mp4)）

![参考になったと返信](docs/videos/03-social.gif)

### 4. 本棚とフォロー、プロフィールの編集

誰もフォローしていないときの「フォロー中」→ 名前の吹き出し → プロフィールと本棚 → フォロー → 「フォロー中」に並ぶ → プロフィールの編集（[MP4 で見る](docs/videos/04-profile.mp4)）

![本棚とフォロー、プロフィールの編集](docs/videos/04-profile.gif)

### 5. スマートフォンの幅（390px）

下までスクロールすると続きの20件を読み込む → 右下のボタンでレビューを書く → 本棚（[MP4 で見る](docs/videos/05-mobile.mp4)）

![スマートフォンの幅](docs/videos/05-mobile.gif)

撮り直すとき：データベースの控えを取って空にし（[運用ガイド](docs/運用ガイド.md) 6章）、`backend` で `npm run demo:seed`・`npm run demo:seed:many` を流してから、`frontend` で `npm run demo:video`（ffmpeg が要る。[frontend/README.md](frontend/README.md)）。

## 文書

| 文書 | 内容 |
| --- | --- |
| [要件定義書](docs/要件定義書.md) | 背景、目的、範囲、開発の段階 |
| [機能一覧](docs/機能一覧.md) | 機能、ユースケース、共通のルール |
| [技術スタック](docs/技術スタック.md) | 使う技術と選んだ理由、中級との違い、費用の抑え方 |
| [データ設計](docs/データ設計.md) | ER 図、テーブル、索引 |
| [画面設計](docs/画面設計.md) | 画面の一覧と移り方、画面ごとの項目、入力のチェック |
| [機能定義書](docs/機能定義書/)（6つ） | 機能ごとの操作の流れ、エラーの文言、サーバーの窓口（API） |
| [非機能要件](docs/非機能要件.md) | 性能、データの保全、運用、アクセシビリティ、セキュリティ、保守性 |
| [受け入れ条件](docs/受け入れ条件.md) | 段階ごとに、完成したかを手で確かめる条件 |
| [テスト設計](docs/テスト設計/)（8つ） | [00 方針](docs/テスト設計/00_方針.md)（テストの層と道具、考え方）、01〜06 層ごとの観点表（リポジトリ、サービス、窓口、画面のロジック、画面の部品、E2E）、[07 性能](docs/テスト設計/07_性能.md)（見本のデータでの索引と速さの確かめの結果） |
| [インフラ構成](docs/インフラ構成.md) | AWS の構成図、通信の流れ、部品の設定、誰が何につながれるか、費用 |
| [運用ガイド](docs/運用ガイド.md) | AWS に作る、デプロイする、ログを見る、片付ける手順。手元のデータベースのバックアップと復元 |
| [画面の見本（モック）](mock/index.html) | HTML・CSS・JavaScript だけの、操作できる画面の見本。`mock/index.html` をブラウザで開く（サーバーは要らない。データは保存しない） |

## 開発の始め方

前もって用意するもの：Docker Desktop（起動しておく）、Node.js 26（CI とサーバーのコンテナと同じ）、Git。コマンドは Windows の PowerShell で書いてある。

1. `.env.example` を写して `.env` を作り、「ここに〜」のパスワードと JWT の鍵を自分で決めた値に書き換える（鍵の作り方は `.env.example` にある。`.env` は GitHub に上げない）
2. MySQL（3306）と、S3 のまねの LocalStack（4566）を起動する

   ```powershell
   docker compose up -d --wait   # 2つが healthy になるまで待つ
   docker compose ps             # 状態を見る
   docker compose down           # 止める（データは残る）
   ```

3. サーバー（3000）を起動する。はじめてのときは、部品を入れてテーブルを作る

   ```powershell
   cd backend
   npm install
   npm run db:migrate   # はじめてのときと、移行が増えたとき
   npm run start:dev
   ```

4. 別の PowerShell で、画面（5173）を起動する

   ```powershell
   cd frontend
   npm install
   npm run dev
   ```

5. ブラウザで `http://localhost:5173` を開き、新規登録する。サーバーの窓口の仕様書（Swagger UI）は `http://localhost:3000/api/docs`

番地は決めてあり、変えない（[技術スタック](docs/技術スタック.md) 5章）。コマンドとテストの流し方の詳しいことは、[backend/README.md](backend/README.md) と [frontend/README.md](frontend/README.md)。

| テスト | 流し方 |
| --- | --- |
| サーバーの単体テスト | `backend` で `npm test` |
| サーバーの窓口のテスト | `backend` で `npm run test:e2e`（使い捨ての MySQL を Docker で立ち上げる） |
| 画面の単体テスト | `frontend` で `npm test` |
| E2E（ブラウザで画面を操作） | `frontend` で `npm run e2e`（MySQL と LocalStack を先に起動しておく） |

プルリクエストのたびに、GitHub Actions（`.github/workflows/check.yml`）が、点検・テスト・ビルド・E2E・infra の点検を流す。

- MySQL は、はじめて起動したときに `scripts/mysql/init` が動き、Prisma Migrate のシャドウ用の権限を付ける。`.env` のユーザー名を変えたときは、`docker compose down -v` でデータごと消してから起動し直す
- LocalStack は、起動のたびに `scripts/localstack/init` が写真用のバケットを作る（LocalStack は止めると中身が消える）
- データベースのバックアップと復元は `scripts/mysql/backup.ps1`・`restore.ps1`（週に1回。[運用ガイド](docs/運用ガイド.md) 6章）

## 見本のデータで動かしてみる

見本のデータ（作りもののユーザー8人、名作の本のレビュー22件〔写真つき9件〕、フォロー、参考になった、返信）を入れて、画面の動きを確かめられる。

1. 本番と同じ作り方で、サーバーと画面を起動する（変更しながら作るときの `start:dev`・`dev` でもよい）

   ```powershell
   cd backend;  npm run build; npm run start:prod   # サーバー（3000）
   cd frontend; npm run build; npm run preview      # 別の PowerShell で。画面（5173）
   ```

2. `backend` で見本のデータを入れる（窓口を通して入れる。もう入れてあれば何もしない）

   ```powershell
   npm run demo:seed
   ```

3. `http://localhost:5173` を開き、見本のユーザーでログインする。メールは `<ユーザー名>@example.com`、パスワードは全員 `demo-password-1`

| ユーザー名 | 表示名 | 見どころ |
| --- | --- | --- |
| `hon_no_mushi` | 本の虫 | 長い感想（『こころ』）、返信のやりとり |
| `yomu_hana` | はな | 写真つきのレビュー |
| `shiori_k` | しおり | 参考になったの多いレビュー |
| `kotoba_tabi` | ことばの旅人 | 読書中の本 |
| `bunko_neko` | 文庫ねこ | 著者のない本（『竹取物語』） |
| `yoru_dokusho` | 夜の読書家 | いちばん多くの人をフォローしている |
| `meisaku_fan` | 名作ファン | 参考になったが5件のレビュー（『走れメロス』） |
| `hajimete` | はじめての読書 | 誰もフォローしておらず、レビューもない（「フォロー中」タブの案内） |
| `tadoku` | 多読家 | 「たくさん」のデータ（下）。短いレビュー50件、読者25人とフォローし合う |

試すとよい操作：レビューを写真つきで投稿する・編集する・削除する、読書中から読了にする、参考になったを付けて取り消す、返信する、名前を押して本棚を見る、フォローする・解除する、「フォロー中」タブ、プロフィールを編集する、ブラウザの幅をスマートフォンくらいに狭める、ログアウトする。

続きの読み込み（下までスクロールすると次の20件を出す）を試すときは、「たくさん」のデータを足す（上のデータは残したまま足す。もう入れてあれば何もしない）。

```powershell
npm run demo:seed:many   # backend で
```

| 一覧 | どこで | 件数 |
| --- | --- | --- |
| タイムライン | 「全体」タブ。本の虫でログインすれば「フォロー中」タブも | 72件（20件ずつ4回） |
| 本棚 | 多読家（`/users/tadoku`）の「読了」タブ | 35件（20件＋15件） |
| フォロー中・フォロワー | 多読家のフォロー数・フォロワー数を押す | 25人・26人 |
| 返信 | 多読家のいちばん新しいレビュー（『五重塔』）の詳細 | 25件 |

下の端が画面に見えているあいだは、続けて読み込む（画面が縦に長いと、スクロールする前に全部そろうことがある）。ブラウザの幅をスマートフォンくらいに狭めると、スクロールで読み込むのが分かりやすい。

Docker を止めて起動し直すと、写真が「写真を読み込めませんでした」になる（手元の LocalStack は止めると中身が消えるが、データベースは残るため）。そのときは、見本の写真を入れ直す（データベースには書かないので「編集済み」は付かない。何度流してもよい。自分で投稿した写真は戻らない）。

```powershell
npm run demo:photos   # backend で。サーバーを起動してから
```

- 投稿の日時は、入れたときの時刻になる（窓口を通して入れるため。「たった今」「N分前」と出る）
- 空のデータベースから始めたいときは、先に [運用ガイド](docs/運用ガイド.md) 6章の台本で控えを取っておく
- AWS に入れるときは、入れ先を変える：`$env:DEMO_BASE_URL = 'https://<CloudFront のアドレス>'; npm run demo:seed`

## 状態

**すべての段階（0〜6）を作り終え、受け入れ条件 7章（全体）まで確かめた。品質チェックも済んだ**（[要件定義書](docs/要件定義書.md) 1.5）。性能も、見本のデータで確かめた（[テスト設計 07](docs/テスト設計/07_性能.md)）。AWS は確かめたあと片付けてある。作り直し方は [運用ガイド](docs/運用ガイド.md)。

| 段階 | 状態 |
| --- | --- |
| 段階0 ひな形 | 完了：MySQL と LocalStack、サーバーと画面のひな形、GitHub Actions の5つの点検 |
| 設計の文書 | 完了：要件定義書、機能一覧、技術スタック、データ設計、画面設計、画面の見本（モック）、機能定義書（6つ）、非機能要件、受け入れ条件、テスト設計 |
| 段階1 新規登録とログイン | 完了：新規登録、ログイン、ログアウト、ログインしていない人を止める、トークンの自動の出し直し、盗まれたトークンの使い回しを見抜く仕組み。受け入れ条件 1章を Chrome・Edge・Firefox の E2E で確かめ、品質チェックの指摘を直した |
| 段階2 読書レビューとタイムライン | 完了：サーバーの窓口（投稿、タイムライン、詳細、修正、ステータスの変更、削除）、タイムラインとレビュー詳細の画面、投稿・編集・ステータスの変更・削除の画面。受け入れ条件 2章を Chrome・Edge・Firefox・Safari（WebKit）の E2E で確かめ、品質チェックの指摘を直した |
| 段階3 参考になったと返信 | 完了：サーバーの窓口（参考になったを付ける・取り消す、返信する・一覧・消す。数は1つのトランザクションと1つの文で足し引き）、参考になったのボタン、返信の入力欄と一覧。受け入れ条件 3章を Chrome・Edge・Firefox・Safari（WebKit）の E2E で確かめ、品質チェックの指摘を直した |
| 段階4 写真 | 完了：レビューに写真を1枚付ける・差しかえる・外す（JPEG・PNG・WebP、5MBまで）。サーバーで中身から形式を確かめ、位置情報を消し、向きを正して S3 に保存し、期限付きの URL で出す。写真の欄と下見、タイムラインとレビュー詳細の写真。受け入れ条件 4章を Chrome・Edge・Firefox・Safari（WebKit）の E2E で確かめ、品質チェックの指摘を直した |
| 段階5 プロフィール、本棚、フォロー | 完了：サーバーの窓口（プロフィール、本棚、プロフィールの編集、フォローする・解除する、フォロー中・フォロワーの一覧、タイムラインの「フォロー中」）、プロフィールと本棚の画面、プロフィール編集の画面、フォロー中・フォロワー一覧の画面、フォローボタン、名前から本棚へのリンク。受け入れ条件 5章を Chrome・Edge・Firefox・Safari（WebKit）の E2E で確かめ、品質チェックの指摘を直した |
| 性能の確かめ | 完了：見本のデータ（ユーザー50人、レビュー1万件、参考になった5万件、返信2万件）で、索引（`EXPLAIN`）、N+1、窓口と画面の速さを確かめた。並べ直しが見つかった3つの索引を作り直した |
| 段階6 AWS で動かす | 完了：サーバーのコンテナ（起動のときに移行、RDS へ TLS、本番は JSON のログ）、Terraform（CloudFront・S3・内側の ALB・ECS Fargate・RDS for MySQL・Secrets Manager・Budgets）、GitHub Actions からのデプロイ（OIDC、Arm のランナー）、infra の点検。受け入れ条件 6章と 4章 6 を AWS で確かめ、`terraform destroy` で片付けた（[インフラ構成](docs/インフラ構成.md)、[運用ガイド](docs/運用ガイド.md)） |
| すべての段階のあとで | 完了：止めて起動し直してもデータが残る、サーバーが止まっていると「サーバーにつながりません」と出る（中継のエラーの扱いを直した）、`mysqldump` のバックアップと復元の台本と手順書を足して一度試した。受け入れ条件 7章を確かめた。見本のデータを入れる台本（たくさんのデータ、写真の入れ直しも）と、ユーザー名・書籍名の吹き出しを足した |
