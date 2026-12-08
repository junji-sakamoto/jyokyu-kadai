<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink, RouterView, useRouter } from 'vue-router'
import AppToast from '@/components/AppToast.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'

/** すべての画面に共通する枠（docs/画面設計.md 4章）。見出しは、ログインしているときだけ出す */
const auth = useAuthStore()
const toast = useToastStore()
const router = useRouter()

/** 送っているあいだは、ログアウトを押せなくする（二度押しの防止。docs/画面設計.md 4章。#38） */
const loggingOut = ref(false)

async function logout(): Promise<void> {
  loggingOut.value = true
  try {
    await auth.logout()
    toast.show('ログアウトしました')
    await router.push({ name: 'login' })
  } finally {
    loggingOut.value = false
  }
}
</script>

<template>
  <header v-if="auth.user" class="app-header">
    <RouterLink to="/" class="app-title">読書記録 SNS</RouterLink>
    <nav class="header-nav" aria-label="メニュー">
      <RouterLink to="/" class="nav-icon" aria-label="ホーム" title="ホーム"><span aria-hidden="true">🏠</span></RouterLink>
      <RouterLink
        :to="{ name: 'profile', params: { username: auth.user.username } }"
        class="nav-icon"
        aria-label="自分の本棚"
        title="自分の本棚"
        ><span aria-hidden="true">📚</span></RouterLink
      >
      <button type="button" class="button button-small" :disabled="loggingOut" @click="logout">ログアウト</button>
    </nav>
  </header>
  <main class="app-main">
    <RouterView />
  </main>
  <ConfirmDialog />
  <AppToast />
</template>

<style scoped>
.app-header {
  align-items: center;
  background: var(--color-background);
  border-bottom: 1px solid var(--color-border);
  display: flex;
  gap: 8px;
  justify-content: space-between;
  padding: 8px 16px;
  position: sticky;
  top: 0;
  z-index: 10;
}

.app-title {
  color: var(--color-text);
  font-size: 1.15rem;
  font-weight: bold;
  text-decoration: none;
  white-space: nowrap;
}

.header-nav {
  align-items: center;
  display: flex;
  gap: 4px;
}

.nav-icon {
  align-items: center;
  border-radius: 8px;
  display: inline-flex;
  font-size: 1.3rem;
  height: 40px;
  justify-content: center;
  text-decoration: none;
  width: 40px;
}

.nav-icon:hover {
  background: var(--color-surface);
}

.app-main {
  margin: 0 auto;
  max-width: 640px;
  padding: 16px;
}
</style>
