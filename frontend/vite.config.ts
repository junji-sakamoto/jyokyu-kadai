import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'

// サーバー（NestJS）の番地。/api で始まる URL は、ここへ取り次ぐ。
// AWS では、CloudFront が同じように /api/* をサーバーへ振り分ける（中級と同じ形）
const api = 'http://127.0.0.1:3000'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    vue(),
    // ブラウザで部品や Pinia の中身を見られる道具（開発中だけ動く）
    vueDevTools(),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  // 番地は 5173 に固定する。ふさがっていたら、別の番地に逃げずに止まる（CLAUDE.md）
  server: {
    port: 5173,
    strictPort: true,
    proxy: { '/api': api },
  },
  // 本番と同じ作り方の画面（npm run build）を出す npm run preview も、同じ番地と取り次ぎにする。
  // 開発用の画面（npm run dev）とは同時に動かせない
  preview: {
    port: 5173,
    strictPort: true,
    proxy: { '/api': api },
  },
})
