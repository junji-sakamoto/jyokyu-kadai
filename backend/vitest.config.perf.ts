import { existsSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

// 性能の確かめ（npm run test:perf。docs/テスト設計/07_性能.md）。
// ふだんは、窓口のテストと同じく使い捨ての MySQL を Testcontainers で立ち上げ、見本のデータを入れて確かめる。
// PERF_USE_ENV_DB=1 のときは、.env と環境変数の接続先を使う（画面で速さを測るため、手元の jyokyukadai_perf に見本のデータを入れる）。
// そのときも、名前が _perf で終わるデータベースでなければ止める（test/perf/performance.perf-spec.ts）
const useEnvDatabase = process.env.PERF_USE_ENV_DB === '1';
const rootEnv = new URL('../.env', import.meta.url);
if (useEnvDatabase && existsSync(rootEnv)) {
  // すでにある環境変数（MYSQL_DATABASE=jyokyukadai_perf など）は上書きしない
  process.loadEnvFile(rootEnv);
}

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/perf/**/*.perf-spec.ts'],
    globalSetup: useEnvDatabase ? [] : ['./test/support/global-setup.ts'],
    // 見本のデータ（約9万行）を入れるので、長めに待つ
    hookTimeout: 600_000,
    testTimeout: 300_000,
    fileParallelism: false,
    // 結果の表（コンソールに出す）を、テストが通ったときもいつも出す
    reporters: ['verbose'],
  },
});
