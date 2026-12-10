# 画面（Vue 3）

読書記録 SNS の画面。Vue 3、Vite、Vue Router、Pinia、TypeScript で作る（[技術スタック](../docs/技術スタック.md)）。

## 動かし方

```powershell
npm install
npm run dev          # http://localhost:5173 で起動する（変更するとすぐ画面に出る）
```

`/api` で始まる URL は、サーバー（`http://127.0.0.1:3000`）へ取り次ぐ（`vite.config.ts`）。ログインなどを使うには、サーバーも起動しておく（スキル `start-servers`）。サーバーが動いていないと、ログイン画面のまま先へ進めない。サーバーの動かし方は [backend/README.md](../backend/README.md)。

エディタ（VS Code、Cursor）には、`.vscode/extensions.json` に書いた拡張機能（Vue の公式、Vitest、Playwright）を入れる。

## コマンド

| コマンド | すること |
| --- | --- |
| `npm run check` | Oxlint（警告も失敗にする）と型のチェック（vue-tsc） |
| `npm test` | 単体テスト（Vitest、jsdom、Testing Library） |
| `npm run test:coverage` | 単体テストと、どこを通ったか（カバレッジ） |
| `npm run build` | 型のチェックをして、`dist` に組み立てる |
| `npm run e2e` | ブラウザ（Chromium）で画面を操作し、サーバーとデータベースまで通して確かめる。サーバー（3000）と画面（5173）が動いていればそれを使い、なければ組み立てて起動する（画面は本番と同じ作り方）。MySQL は先に起動しておく |
| `npm run e2e:all-browsers` | 同じ確かめを、Chromium・Firefox・Edge・WebKit で流す（受け入れ条件は Chrome・Edge・Firefox で確かめ、Safari の代わりに WebKit。WebKit は先に `npx playwright install webkit` で入れる） |
| `npm run demo:video` | README の機能ごとの動画（字幕つき）を撮り、`docs/videos` に MP4 と GIF を置く（`playwright.config.demo.ts`、台本は `e2e/demo-video/*.video.ts`、変換は `scripts/demo-video-convert.mjs`）。見本のデータだけを入れたデータベースで、サーバーと画面を先に起動しておく。ffmpeg が要る。E2E と CI には入らない |

はじめて流す前に、`npx playwright install chromium firefox msedge` でブラウザを入れる。テストのユーザーは毎回ちがう名前で作るので、手元の開発用のデータとはぶつからない（そのぶん、手元のデータベースにテストのユーザーがたまる）。

## フォルダ

| 場所 | 中身 |
| --- | --- |
| `src/main.ts` | 起動の入り口。Pinia と Vue Router を組み込み、ログインの期限切れのときの動き（ログイン画面へ）を決める |
| `src/App.vue` | すべての画面に共通する枠（見出しはログイン中だけ。🏠、自分の本棚〈📚〉、ログアウト）、お知らせ、確認ダイアログ（S-8） |
| `src/router/` | 画面と URL の対応と、ログインしていない人を止めるガード |
| `src/views/` | 画面（URL ごとに1つ。ログイン、新規登録、タイムライン〈HomeView〉、レビュー詳細、プロフィールと本棚〈S-5〉、プロフィール編集〈S-6〉、フォロー中・フォロワー一覧〈S-7〉） |
| `src/components/` | いくつもの画面で使う部品（入力欄、お知らせ、レビューの表示、「← 戻る」、確認ダイアログ、レビューのダイアログ〈S-9〉、押せない理由を出すボタン、星の入力、写真の選択と表示、参考になった、返信の一覧と入力、フォローボタン） |
| `src/composables/` | いくつもの画面で同じ動き：自分のレビューのボタン（読了にする・編集・削除）と S-9 の開け閉め、20件ずつ読む一覧（古い返事は捨てる）、下までスクロールしたら続きを読む |
| `src/api/` | サーバーとの通信（ここ以外で fetch を書かない）。期限切れのトークンを1回だけ出し直して送り直す |
| `src/stores/` | いくつもの画面で使うデータ（Pinia）：ログイン中のユーザー、お知らせ、確認ダイアログ |
| `src/validation/`、`src/utils/` | 入力のチェック（画面設計 13章。レビュー、返信、写真、プロフィール）、文字数の数え方、日時の出し方（「3分前」など。日本の時刻）、ログイン後の戻り先の確かめ |
| `src/assets/main.css` | 全体の見た目（色の変数、ダークモード、ボタン・入力欄、レビューの表示、ダイアログ） |
| `src/**/__tests__/` | 単体テスト（観点表は docs/テスト設計/04・05） |
| `e2e/` | ブラウザでのテスト（`e2e/demo-video/` は README の動画を撮る台本） |
