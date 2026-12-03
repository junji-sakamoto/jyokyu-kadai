# 画面（Vue 3）

読書記録 SNS の画面。Vue 3、Vite、Vue Router、Pinia、TypeScript で作る（[技術スタック](../docs/技術スタック.md)）。

## 動かし方

```powershell
npm install
npm run dev          # http://localhost:5173 で起動する（変更するとすぐ画面に出る）
```

`/api` で始まる URL は、サーバー（`http://127.0.0.1:3000`）へ取り次ぐ（`vite.config.ts`）。サーバーの動かし方は [backend/README.md](../backend/README.md)。

エディタ（VS Code、Cursor）には、`.vscode/extensions.json` に書いた拡張機能（Vue の公式、Vitest、Playwright）を入れる。

## コマンド

| コマンド | すること |
| --- | --- |
| `npm run check` | Oxlint（警告も失敗にする）と型のチェック（vue-tsc） |
| `npm test` | 単体テスト（Vitest、jsdom、Testing Library） |
| `npm run test:coverage` | 単体テストと、どこを通ったか（カバレッジ） |
| `npm run build` | 型のチェックをして、`dist` に組み立てる |
| `npm run e2e` | ブラウザ（Chromium）で画面を操作して確かめる。本番と同じ作り方の画面を 5173 で出してから流す |

はじめて `npm run e2e` を流す前に、`npx playwright install chromium` でブラウザを入れる。

## フォルダ

| 場所 | 中身 |
| --- | --- |
| `src/main.ts` | 起動の入り口。Pinia と Vue Router を組み込む |
| `src/App.vue` | すべての画面に共通する枠（見出し） |
| `src/router/` | 画面と URL の対応 |
| `src/views/` | 画面（URL ごとに1つ） |
| `src/assets/main.css` | 全体の見た目（色の変数、ダークモード） |
| `src/__tests__/` | 単体テスト |
| `e2e/` | ブラウザでのテスト |
