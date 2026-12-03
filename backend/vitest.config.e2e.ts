import { defineConfig } from 'vitest/config';

// 窓口のテスト（npm run test:e2e）。使い捨ての MySQL を Testcontainers で立ち上げてから流す
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    // 窓口のテストと、MySQL が要るリポジトリのテスト
    include: ['**/*.e2e-spec.ts', 'src/**/*.repository.spec.ts'],
    globalSetup: ['./test/support/global-setup.ts'],
    // コンテナの立ち上げに時間がかかるので、長めに待つ
    hookTimeout: 120_000,
    testTimeout: 30_000,
    // テストどうしが同じデータベースを使うので、1つずつ流す
    fileParallelism: false,
  },
});
