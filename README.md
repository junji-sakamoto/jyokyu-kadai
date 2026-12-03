# 読書記録 SNS（上級課題）

読んでいる本・読み終えた本のレビューを、星評価と写真を付けて投稿し、読書仲間と共有する SNS。

スクールの上級課題として、中級課題のタイムライン SNS（`../cyukyu-timeline`）を応用して作る。画面・サーバー・データベースは、中級と別の技術を使う。

| 分類 | 中級 | 上級 |
| --- | --- | --- |
| 画面 | React | Vue 3 |
| サーバー | Spring Boot（Java） | NestJS（TypeScript） |
| データベース | PostgreSQL ＋ MyBatis | MySQL ＋ Prisma |
| インフラ | AWS（CloudFront、S3、ECS Fargate、RDS）、Terraform | 同じ |

## 課題の必須機能との対応

| 課題の必須機能 | このアプリ |
| --- | --- |
| 投稿 | 読書レビュー（書籍名、著者、星評価、感想、写真） |
| いいね | 参考になった |
| コメント | レビューへの返信 |
| フォロー | 読書仲間をフォロー |
| 追加要素 | 星評価（1〜5）、読書中・読了のステータスと本棚 |

## 文書

| 文書 | 内容 |
| --- | --- |
| [要件定義書](docs/要件定義書.md) | 背景、目的、範囲、開発の段階 |
| [機能一覧](docs/機能一覧.md) | 機能、ユースケース、共通のルール |
| [技術スタック](docs/技術スタック.md) | 使う技術と選んだ理由、中級との違い、費用の抑え方 |
| [データ設計](docs/データ設計.md) | ER 図、テーブル、索引 |
| [画面設計](docs/画面設計.md) | 画面の一覧と移り方、画面ごとの項目、入力のチェック |
| [機能定義書](docs/機能定義書/)（6つ） | 機能ごとの操作の流れ、エラーの文言、サーバーの窓口（API） |
| [画面の見本（モック）](mock/index.html) | HTML・CSS・JavaScript だけの、操作できる画面の見本。`mock/index.html` をブラウザで開く（サーバーは要らない。データは保存しない） |

## 開発の始め方

Docker Desktop を起動しておく。

1. `.env.example` を写して `.env` を作り、「ここに〜」のパスワードを自分で決めた値に書き換える（`.env` は GitHub に上げない）
2. MySQL（3306）と、S3 のまねの LocalStack（4566）を起動する

```powershell
docker compose up -d --wait   # 2つが healthy になるまで待つ
docker compose ps             # 状態を見る
docker compose down           # 止める（データは残る）
```

- MySQL は、はじめて起動したときに `scripts/mysql/init` が動き、Prisma Migrate のシャドウ用の権限を付ける。`.env` のユーザー名を変えたときは、`docker compose down -v` でデータごと消してから起動し直す
- LocalStack は、起動のたびに `scripts/localstack/init` が写真用のバケットを作る（LocalStack は止めると中身が消える）

## 状態

段階0（ひな形）は終わり、段階1の前にそろえる設計の文書を書いているところ。

- 動くもの：MySQL と LocalStack、サーバー（[backend](backend/README.md)。`/health`）、画面（[frontend](frontend/README.md)。はじめの画面だけ）のひな形、GitHub Actions の5つの点検
- 書いた文書：要件定義書、機能一覧、技術スタック、データ設計、画面設計、画面の見本（モック）、機能定義書（6つ）
- これから書く文書：非機能要件、受け入れ条件、テスト設計の方針
- 次の段階：段階1（新規登録とログイン）
