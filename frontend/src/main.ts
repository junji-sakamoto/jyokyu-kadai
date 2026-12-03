import './assets/main.css'

import { createApp } from 'vue'
import { createPinia } from 'pinia'

import App from './App.vue'
import { setSessionExpiredHandler } from './api/client'
import router from './router'
import { useAuthStore } from './stores/auth'

const app = createApp(App)

// Pinia：いくつもの画面で使うデータ（ログイン中のユーザーなど）の置き場所
app.use(createPinia())
app.use(router)

// トークンの出し直しもできなかったとき（ログインの期限切れ）は、ログイン画面へ移し、
// ログインしたら今の画面へ戻れるようにする（docs/機能定義書/01_新規登録とログイン.md 4.5）
setSessionExpiredHandler(() => {
  useAuthStore().markSessionExpired()
  void router.push({ name: 'login', query: { redirect: router.currentRoute.value.fullPath } })
})

app.mount('#app')
