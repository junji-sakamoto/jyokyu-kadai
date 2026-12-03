import { defineConfig } from 'vitest/config';

// 単体テスト（npm test）。データベースは使わない（使うものは test/ の窓口のテストへ）
export default defineConfig({
  // Resolves the path aliases declared in tsconfig.json, including the ones
  // added by `nest g library`. Requires Vite 8, which ships this option.
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.spec.ts'],
    // リポジトリのテストは MySQL が要るので、窓口のテスト（vitest.config.e2e.ts）で流す（docs/テスト設計/00_方針.md 1章）
    exclude: ['**/node_modules/**', '**/*.repository.spec.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      // Prisma が作るコードと、起動の入り口は測らない（docs/テスト設計/00_方針.md 3章）
      exclude: ['src/generated/**', 'src/**/*.spec.ts', 'src/main.ts'],
    },
  },
});
