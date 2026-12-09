---
name: quality-check
description: このアプリの品質をチェック（レビュー）する。フロントエンドは Oxlint・型・ビルド・テスト・Vue のアンチパターン、バックエンドは Oxlint・型・ビルド・テスト・NestJS と Prisma のアンチパターン（ログインと権限、件数の集計、N+1、S3 を含む）、インフラは Terraform とデプロイのスクリプトと AWS の設定の安全さ、さらに設計書と実装のずれを点検する。品質チェック、品質管理、コードレビュー、「標準から外れていないか見て」「設計書と実装が合っているか見て」「Terraform を点検して」と言われたときに必ず使う。
---

# 品質をチェックする

中級（`../cyukyu-timeline`）のスキルを写し、Vue・NestJS・Prisma・MySQL に合わせて直したもの（#7）。

このアプリの品質を、次の4つの区分で点検する。

| 区分 | 点検すること |
| --- | --- |
| (1) フロントエンド | Oxlint、型のチェック、ビルド、テスト、Vue のアンチパターンのチェック |
| (2) バックエンド | Oxlint、型のチェック、ビルド、テスト、NestJS と Prisma のアンチパターンのチェック |
| (3) ドキュメントの整合性 | 設計書と実装のずれのチェック |
| (4) インフラ | Terraform の書き方・文法・実際の AWS との差、デプロイのスクリプトの文法、AWS の設定の安全さのチェック |

どの区分も、**コマンドで自動で点検できるもの**を先に実行し、そのあとで**チェックリストを目で確かめる**。

まだ作っていない区分（例：`infra` のフォルダがない）は、点検せずに「まだない」と報告する。

## 必ず守ること

- 点検だけを頼まれたときは、ファイルを変えない。結果を報告し、直すかどうかをユーザーに確かめる。
- 直すときは、CLAUDE.md の流れ（イシュー → ブランチ → コミット → プルリクエスト）で行う。
- コマンドが失敗したときは、失敗したことと、その出力をそのまま報告する。「たぶん大丈夫」とまとめない。
- 指摘には、必ず理由を付ける。「どの文書の何章と違うか」「どの標準（Vue・NestJS・Prisma の公式の説明など）から外れているか」を書く。
- インフラの点検では、AWS の上のものを変えない。`terraform apply`、`terraform destroy`、デプロイは実行しない。`terraform plan` までにする。
- 秘密の値（`.env` の中身、アクセスキー、パスワード）は、報告に書き出さない。
- 確かめのために、わざと誤りを入れたファイルを作るときは、プロジェクトの外（一時フォルダ）に作る。プロジェクトの中に作ると、`.claude/settings.json` の禁止で消せない。

## (1) フロントエンド

`frontend` フォルダで実行する。

### 1-1 コマンドでの点検

```powershell
npm run check           # Oxlint（警告1つで失敗）と型のチェック（vue-tsc）
npm run test:coverage   # 単体テスト（Vitest）とカバレッジ
npm run build           # 型のチェックとビルド
```

- Oxlint の設定は `frontend/.oxlintrc.json`。`.vue` の `<script>` も点検する（#5 で確かめた）。
- ルールを外している行（`oxlint-disable-next-line`）には、外した理由のコメントがあるかを確かめる。理由のないものは指摘する。

### 1-2 ブラウザでの確かめ（E2E）

```powershell
npm run e2e
```

- 道具は Playwright（設定は `frontend/playwright.config.ts`、テストは `frontend/e2e/`）。画面は本番と同じ作り方（build ＋ preview）で 5173 に出す。
- サーバーにつなぐテストを足したら、先にスキル `start-servers` でデータベースとサーバーを起動しておく。
- 画面の動きを確かめるときは、窓口（API）を直接呼ぶだけで済ませない。ボタンを押す、「戻る」を押す、読み込み直す、などの操作は、この E2E で確かめる。

### 1-3 Vue のアンチパターンのチェック（目で確かめる）

| 観点 | 良くない例 | 正しい形 |
| --- | --- | --- |
| 書き方の形 | Options API と Composition API がまざる | `<script setup lang="ts">` にそろえる |
| props の扱い | 子の部品で props を書き換える | 親に `emit` で知らせ、親が書き換える。`v-model` が要るなら `defineModel` |
| リアクティブの崩れ | `reactive` のオブジェクトを分割代入し、リアクティブでなくなる。props を分割代入して、変化が届かない | `toRefs`、`storeToRefs`（Pinia）を使う。Vue 3.5 の props の分割代入は、`watch` に渡すときに関数で包む |
| computed と watch | 計算で求められる値を、`watch` で別の `ref` に写す。`computed` の中で値を書き換えたり、通信したりする | 計算で求められる値は `computed`。`computed` は副作用なし。通信はイベントハンドラーか、必要なときだけ `watch` |
| 古い返事の上書き | タブ（全体／フォロー中）や本棚のタブを切り替えたあと、前の返事が後から届いて画面を上書きする | `watch` の `onCleanup`（`onWatcherCleanup`）や `AbortController` で、古い返事を捨てる |
| 後始末 | `onMounted` で付けた監視（スクロールの読み込みなど）を外さない | `onUnmounted` で外す |
| リストの key | `v-for` の key に、配列の番号（index）を使う。key がない | レビューやユーザーの id など、変わらない値を key にする |
| v-if と v-for | 同じ要素に `v-if` と `v-for` を書く | `computed` で絞り込んでから `v-for`、または `<template>` で包む |
| 状態の置き場所 | ログイン中のユーザーを、画面ごとに別々に持つ。同じ数（参考になった数）を一覧と詳細で別々に持ち、ずれる | いくつもの画面で使うものは Pinia に1か所だけ置く |
| 部品の大きさ | 1つの部品に、状態、通信、表示がまとめて入っている | 状態と通信はコンポーザブル（`useXxx`）やストアへ、表示は部品へ分ける |
| 画面を先に変える操作 | 「参考になった」やフォローで画面を先に書き換えたのに、保存に失敗しても元に戻さない。素早く押すと数がずれる | 失敗したら押す前に戻し、お知らせに出す。返事が来るまで次の頼みを送らない |
| 二度押し | 投稿や返信のボタンを、送っているあいだも押せる | 送っているあいだは押せなくする |
| 文字の表示 | `v-html` で、入力した文字（感想、返信）を HTML として出す | `{{ }}` で文字として出す |
| ログインの期限切れ | サーバーが `401` を返しても、そのまま画面に残る | リフレッシュを試し、だめならログイン画面へ移す（ルーターのガード） |
| 星評価 | 星を色だけで示す。マウスでしか選べない | 「星4つ（5段階）」のように文字でも示す。ラジオボタンなどで、キーボードでも選べる |
| アクセシビリティ | ラベルのない入力欄。キーボードで届かない操作。アイコンだけのボタンに名前がない | `label`、フォーカスの枠、`aria-label`、`<dialog>` |
| 通信 | 部品の中に `fetch` を直接書く | サーバーとの通信を1か所（`src/api/`）にまとめ、部品からはそれを呼ぶ |

## (2) バックエンド

`backend` フォルダで実行する。テストのために、Docker Desktop を起動し、MySQL を動かしておく（スキル `start-servers`）。

### 2-1 コマンドでの点検

```powershell
npm run check      # Oxlint（警告1つで失敗。型の情報も使う）と型のチェック（tsc）
npm run build      # Prisma のコードを作ってから、nest build
npm run test:cov   # 単体テスト（Vitest）とカバレッジ
npm run test:e2e   # 窓口のテスト（Supertest。MySQL につなぐ）
```

- `prisma/schema.prisma` を変えたのに、`prisma/migrations/` に SQL のファイルがないときは指摘する（`npx prisma migrate status` で確かめる）。

### 2-2 NestJS と Prisma のアンチパターンのチェック（目で確かめる）

| 観点 | 良くない例 | 正しい形 |
| --- | --- | --- |
| 部品のつなぎ方 | 部品の中で `new` してサービスや `PrismaClient` を作る | コンストラクタで受け取る（DI）。`PrismaClient` は `PrismaService` の1つだけ |
| 置き場所 | コントローラーに、データベースの処理や判断を書く。サービスの中に Prisma の問い合わせを直接書く | コントローラーは受け取りと返事だけ。判断はサービス、データベースの読み書きはリポジトリ（`*.repository.ts`。中級の Mapper にあたる。`docs/テスト設計/00_方針.md` 1章） |
| ESM の import | 相対の import の末尾に `.js` がない。`__dirname` を使う | `./xxx.js` と書く。`import.meta.dirname` を使う（NestJS 12 は ESM だけ） |
| 返すデータ | Prisma が返すユーザーの行をそのまま返す。`passwordHash` が画面に出る | `select` で要る列だけを読むか、返す用の形に詰め替える |
| ID の型 | `BigInt` の ID をそのまま JSON にする（エラーになる） | 文字列にして返す（`docs/データ設計.md` 2.1） |
| 入力のチェック | 受け取ったデータを、チェックせずに使う。星評価やステータスを確かめない | ValidationPipe（`whitelist: true`、`forbidNonWhitelisted: true`）とデータの形のクラスで、文字数・1〜5・決まった値を確かめる（`docs/機能一覧.md` 3.2） |
| トランザクション | 「参考になった」の追加と数の足し算を、別々に行う | `prisma.$transaction` で1つにまとめる（`docs/データ設計.md` 4.2） |
| 件数の更新 | 数を読んで1足して書く（同時に押すと数がずれる） | `{ increment: 1 }` や SQL の `helpful_count + 1` で、1つの文で足す |
| N+1 問題 | 一覧のレビュー1件ごとに、書いた人や「参考になったか」を問い合わせる | `include`・`select` でまとめて読む。「参考になったか」は ID の一覧で1回だけ調べる（`docs/データ設計.md` 4.1）。開発中は Prisma のログで SQL の数を確かめる |
| 生の SQL | `$queryRawUnsafe` に、文字のつなぎ合わせで値を入れる | `$queryRaw` のテンプレート（`` $queryRaw`... ${値}` ``）で渡す（SQL インジェクションを防ぐ） |
| テーブルの変更 | 手でテーブルを変える。`prisma db push` を使う。すでに当てた `migrations/` の SQL を書き換える | `npm run db:migrate` で新しい SQL を作る。CHECK 制約は、作られた SQL に手で書き足す（`docs/データ設計.md` 2.1） |
| HTTP の使い方 | 作ったのに 200 を返す。エラーを 200 で返す | 作ったら 201、返すものがなければ 204、ないものは 404、ぶつかったら 409、ログインしていなければ 401 |
| エラーの返し方 | 窓口ごとに、エラーの本文の形がばらばら | 例外フィルターで ProblemDetail（RFC 9457）にそろえる（`docs/機能一覧.md` 3.5） |
| 操作してよい人 | レビューや返信の削除・修正で、作った人かを確かめない。送られてきたユーザー ID を信じる | ガードで取り出したログイン中のユーザーと、作った人を比べる。違えば「見つかりません」（`docs/機能一覧.md` 3.1） |
| 自分への操作 | 自分のレビューに「参考になった」、自分をフォローできる | サーバーで止める。自分のフォローは MySQL の CHECK 制約で守れないので、テストで必ず確かめる（`docs/データ設計.md` 2.6） |
| ログイン | パスワードをそのまま保存する。トークンを localStorage や JavaScript から読める Cookie に置く。リフレッシュトークンをそのまま保存する。JWT の鍵をコードに書く | bcrypt で保存する。トークンは HttpOnly の Cookie。リフレッシュトークンはハッシュだけ保存し、使うたびに取りかえる。鍵は `.env`（`docs/技術スタック.md` 2章） |
| CSRF | Cookie でログインするのに、なりすましの対策がない | SameSite=Strict と `Origin` ヘッダーの確認（`docs/技術スタック.md` 2章） |
| 写真 | 拡張子だけで画像かを決める。利用者のファイル名で S3 に保存する。S3 を誰でも見られる形にする | 中身の先頭で確かめる。ランダムな名前で保存する。署名付き URL で出す（`docs/機能一覧.md` 3.2） |
| S3 の後片付け | レビューの削除や写真の差しかえで、S3 の写真が消え残る。データベースより先に S3 を消す | データベースの変更が成功したあとで、S3 の写真を消す（`docs/データ設計.md` 4.3） |
| 設定 | `process.env` をあちこちで直接読む | `ConfigService` から読む（`prisma7.config.ts` だけは例外） |
| ログ | `console.log` を使う。パスワードやトークンを記録に書く | NestJS の `Logger` を使う。秘密の値は書かない |
| テスト | 権限（他人のレビューを消せない）と重なり（2回押しても1回）のテストがない。開発用のデータベースの中身に頼る | 権限と重なりのテストを書く。テストごとにデータを用意して片付ける |
| 秘密の情報 | パスワードやアクセスキーをコードや GitHub に置く（このリポジトリは公開している） | `.env` に書き、`.gitignore` に入れる |
| 待ち受ける範囲 | `app.listen(3000)` のように、すべての接続口で待ち受ける（同じ Wi-Fi のほかの端末からもつながる） | 手元は `127.0.0.1` だけ。コンテナでだけ環境変数 `HOST=0.0.0.0`（`backend/src/main.ts`。#22） |

## (3) ドキュメントの整合性

設計書と実装を照らし合わせ、ずれを探す。

| 文書 | 照らし合わせる実装 | 見るところ |
| --- | --- | --- |
| `docs/要件定義書.md` | 全体 | 作るもの・作らないもの（3章）、開発の段階（1.5）、決めたこと（6章） |
| `docs/機能一覧.md` | 画面とサーバー全体 | 機能（1章）がそろっているか、共通のルール（3章：操作してよい人、入力のルール、星評価とステータス、20件ずつの読み込み、エラーの返し方） |
| `docs/データ設計.md` | `backend/prisma/schema.prisma`、`backend/prisma/migrations/` | テーブルの列・型・制約（2章）、索引（3章）、件数の持ち方と SQL（4章） |
| `docs/画面設計.md` | `frontend/src/` の画面と部品、`frontend/src/router/` | 画面の一覧と URL（1章）、レビューの表示（7章）、ボタンやメッセージの文言、ダイアログ（12章）、入力のチェックの文字数とメッセージ（13章） |
| `docs/機能定義書/*.md` | 画面の動き、`backend/src/` のコントローラーとサービス | 操作の流れ（3章）、機能ごとの定義（4章）、エラーの文言（5章）、サーバーの窓口の方法・パス・送るもの・返すもの・エラーの `code`（7章、01 の 7.1） |
| `docs/技術スタック.md` | `frontend/package.json`、`backend/package.json`、`compose.yaml`、`.github/workflows/` | 使っている道具とバージョン（7章）、番地（5章） |
| `docs/非機能要件.md` | 設定ファイル、`backend/src/main.ts`、`infra/*.tf` | 性能と N+1（2章）、データの保全（3章）、ログ（4章）、アクセシビリティ（5章）、セキュリティ（6章）、コードの分け方（7章） |
| `docs/受け入れ条件.md` | 画面とサーバー全体、E2E のテスト | その段階の条件を、手で（または E2E で）確かめられるか |
| `docs/テスト設計/*.md` | `backend/src/**/*.spec.ts`、`backend/test/`、`frontend/src/**/__tests__/`、`frontend/e2e/` | テストの層と道具（00 の 1章）、観点表の No とテストの対応、分岐網羅の目標（00 の 3章） |
| `docs/インフラ構成.md` | `infra/*.tf`、`infra/functions/`、`backend/Dockerfile` | 部品と設定の表（RDS のバージョン、タスクの CPU・メモリ、環境変数）、誰が何につながれるか、費用の見込み |
| `docs/運用ガイド.md` | `scripts/infra/`、`scripts/mysql/`、`.github/workflows/deploy.yml`、`infra/terraform.tfvars.example`、`compose.yaml` | 作り方・デプロイ・ログの見方・片付け方・手元のバックアップと復元の手順が、今のコマンドと変数の名前で動くか |
| `README.md`、`backend/README.md`、`frontend/README.md` | 全体 | 起動のしかた、コマンド、フォルダの構成 |
| `CLAUDE.md`、このスキル、`start-servers` | 全体 | 番地、コマンドの名前 |

新しい設計の文書を足したら、この表にも足す。

- ずれを見つけたら、**実装を正として文書を直すか、文書を正として実装を直すか**を、ユーザーに確かめる。
- まだ作っていない機能（開発の段階が先のもの。`docs/要件定義書.md` 1.5）は、ずれではなく「未実装」として分けて報告する。
- 文書を直したときは、Mermaid の図が壊れていないかも確かめる。
- 文書の中のリンク（`[文書](ファイル)` や `#見出し`）の先が、あるかも確かめる。

## (4) インフラ

`infra` フォルダは、段階6（AWS で動かす）で、中級の `infra/` を写して作る。それまでは「まだない」と報告する。作ったら、次を点検する。

リポジトリの一番上のフォルダで、PowerShell で実行する。`terraform plan` は AWS に読みに行くので、AWS CLI でログインしておく（`aws sts get-caller-identity` で確かめる）。

### 4-1 Terraform の書き方と文法

```powershell
terraform -chdir=infra fmt -check -recursive
terraform -chdir=infra validate
```

- `fmt -check` は、書き方がそろっていないファイルの名前を表示して失敗する。直すときは `terraform -chdir=infra fmt`。
- `validate` の前に `terraform init` が要る（`infra/.terraform` がないとき）。

### 4-2 実際の AWS との差（ドリフト）

```powershell
terraform -chdir=infra plan -detailed-exitcode
```

- 終わり方が 0 なら差がない。2 なら差がある。差があれば、どの部品の何が違うかを報告する。
- `-/+`（消して作り直す）や `-`（消す）が出たときは、特に重く扱う。RDS が作り直されるとデータが消える。S3 のバケットが消えると写真が消える。
- `terraform destroy` で片付けてあるときは、全部が「作る」（`+`）と出るのが正しい。そのときは差として報告せず、「片付けてある」と伝える。`plan` は AWS にお金をかけない。`apply` はしない。

### 4-3 スクリプトの文法

```powershell
Get-ChildItem scripts -Recurse -Filter *.ps1 | ForEach-Object { $errs = $null; $null = [System.Management.Automation.Language.Parser]::ParseFile($_.FullName, [ref]$null, [ref]$errs); "$($_.Name): 誤り $($errs.Count) 件" }

# コンテナの中で動くシェルスクリプト（scripts/mysql/init、scripts/localstack/init）。Git に付いてくる bash で文法だけを確かめる
$bash = Join-Path (Split-Path (Split-Path (Get-Command git).Source)) 'bin\bash.exe'
Get-ChildItem scripts -Recurse -Filter *.sh | ForEach-Object { & $bash -n $_.FullName; "$($_.Name): $LASTEXITCODE" }
```

- 動かしてみる確かめ（デプロイ）は、ユーザーに頼まれたときだけ行う。

### 4-4 Terraform と AWS の設定のチェック（目で確かめる）

中級の版 0.3 と同じ構成（CloudFront、S3、内側の ALB、ECS Fargate、RDS for MySQL）を前提にする。

| 観点 | 良くない例 | 正しい形 |
| --- | --- | --- |
| 公開してはいけない値 | アクセスキー、パスワード、秘密鍵、AWS のアカウント番号、自分の IP アドレスを、`.tf` や文書やコミットに書く（このリポジトリは公開している） | 書かない。state のバケット名は `terraform init -backend-config` で渡す（`backend.hcl` は Git に入れない） |
| パスワード | `password = "..."` を書く。Terraform の state にパスワードが残る | RDS に作らせて Secrets Manager に置く（`manage_master_user_password = true`） |
| 外からの入り口 | ALB をインターネット向けにする。ALB やタスクのセキュリティグループに `0.0.0.0/0` を入れる | 入口は CloudFront だけ。ALB は内側（internal）で、CloudFront の出どころの番地の一覧（prefix list）からだけ。タスクの 3000 番は ALB のセキュリティグループからだけ。RDS の 3306 番はタスクのセキュリティグループからだけ |
| HTTPS | CloudFront で HTTP のまま画面を返す | `viewer_protocol_policy = "redirect-to-https"` |
| データベースへの入り口 | `publicly_accessible = true`。パブリックサブネットに置く。暗号化しない接続 | `publicly_accessible = false`。プライベートサブネット。TLS でつなぐ（タスク定義の `DB_SSL_CA` と、パラメーターグループの `require_secure_transport = 1`。#98・#100） |
| S3 の公開 | バケットのパブリックアクセスのブロックを外す。S3 のウェブサイトの機能を使う | すべてブロックする。画面は OAC で CloudFront からだけ、写真は署名付き URL で出す |
| 暗号化 | RDS、S3 が暗号化されていない | `storage_encrypted = true`、S3 のサーバー側の暗号化 |
| 権限 | タスクのロールやデプロイのロールに `*` を付ける | タスクロールは写真のバケットだけ。実行ロールはイメージ・ログ・秘密だけ。GitHub のデプロイ用ロールは要るものだけ |
| GitHub から借りるロール | OIDC の `sub` の条件がない、または `repo:持ち主/*` のように広い | `aud` が `sts.amazonaws.com`、`sub` がこのリポジトリの main だけ |
| ヘルスチェック | ALB のヘルスチェックの URL が、中級の `/actuator/health` のまま | `/health`（データベースにつながらなければ 503） |
| 費用 | 大きすぎる型を使う。使い終わっても片付けない | いちばん小さい型。確かめたら `terraform destroy` で片付ける（`docs/技術スタック.md` 4.1） |
| 版の固定 | provider の版を書かない。`.terraform.lock.hcl` を Git に入れない | `required_providers` に版を書き、`.terraform.lock.hcl` を Git に入れる |
| state と秘密のファイル | `*.tfstate`、`*.tfvars`、保存した plan（`tfplan`）、`.env` を Git に入れる | `.gitignore` に入っているかを確かめる |
| 改行 | コンテナで動く `.sh` が CRLF になる | `.gitattributes` で LF に固定する |
| スクリプトの止まり方 | シェルスクリプトで失敗しても先へ進む | `set -euo pipefail`。PowerShell は `$ErrorActionPreference = 'Stop'` と `$PSNativeCommandUseErrorActionPreference = $true` |

## 報告のしかた

区分ごとに、次の形でユーザーに伝える。

1. コマンドの結果：実行したコマンドと、通ったか失敗したか（失敗したときは出力）
2. 指摘の表

| 区分 | 問題 | 理由（どの文書か、どの標準か） | 直し方 | 重さ |
| --- | --- | --- | --- | --- |
| フロントエンド | （例）「参考になった」に失敗しても、数が元に戻らない | `docs/機能一覧.md` 1.3、このスキルの 1-3 | 失敗したときに、前の状態に戻す処理を足す | 中 |
| バックエンド | （例）レビューの削除で、消す人が書いた人かを確かめていない | `docs/機能一覧.md` 3.1 では、サーバーでも必ず確かめる | ログイン中のユーザーと書いた人を比べ、違えば 404 を返す | 高 |
| インフラ | （例）タスクのセキュリティグループで 3000 番を外に開けている | このスキルの 4-4 では、ALB のセキュリティグループからだけ | ルールを ALB からだけに絞る | 高 |

3. 良くできている点も、短く添える
