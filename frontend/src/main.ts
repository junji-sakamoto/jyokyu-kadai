import './assets/main.css'

import { createApp } from 'vue'
import { createPinia } from 'pinia'

import App from './App.vue'
import router from './router'

const app = createApp(App)

// Pinia：いくつもの画面で使うデータ（ログイン中のユーザーなど）の置き場所。段階1から使う
app.use(createPinia())
app.use(router)

app.mount('#app')
