import { fileURLToPath } from 'node:url'
import { mergeConfig, defineConfig, configDefaults } from 'vitest/config'
import viteConfig from './vite.config.ts'

// 単体テスト（Vitest）。npm test で動かす。ブラウザの代わりに jsdom を使う
export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: 'jsdom',
      exclude: [...configDefaults.exclude, 'e2e/**'],
      // 1つのテストの時間切れ（決まりは5秒）。画面の待ち時間（test-setup.ts の3秒）を含むテストや、
      // 長い文字を1文字ずつ入れるテストが、パソコンが重いときに途中で止まらないようにする（#47）
      testTimeout: 15_000,
      root: fileURLToPath(new URL('./', import.meta.url)),
      // toBeInTheDocument() などの、画面を確かめる書き方を使えるようにする
      setupFiles: ['./src/test-setup.ts'],
      coverage: {
        provider: 'v8',
        include: ['src/**/*.{ts,vue}'],
        exclude: ['src/**/__tests__/**', 'src/test-setup.ts'],
      },
    },
  }),
)
