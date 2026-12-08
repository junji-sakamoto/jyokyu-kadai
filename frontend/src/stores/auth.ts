import { defineStore } from 'pinia'
import { ref } from 'vue'
import * as authApi from '@/api/auth'
import { ApiError } from '@/api/client'

/**
 * ログイン中のユーザー（いくつもの画面で使うので、ここに1か所だけ置く）。
 * docs/機能定義書/01_新規登録とログイン.md 4.6
 */
export const useAuthStore = defineStore('auth', () => {
  const user = ref<authApi.Me | null>(null)
  /** サーバーに「今ログインしているのは誰か」をもう聞いたか */
  const loaded = ref(false)
  /** ログインの期限が切れて、ログイン画面へ移されたか（ログイン画面で文言を出す） */
  const sessionExpired = ref(false)

  /** 画面を開いたとき（読み込み直したときも）に1回だけ、サーバーに聞く */
  async function ensureLoaded(): Promise<void> {
    if (loaded.value) return
    try {
      user.value = await authApi.fetchMe()
    } catch (error) {
      user.value = null
      // ログインしていない（401）、サーバーにつながらないときは「ログインしていない」として進める。それ以外は知らせる
      if (!(error instanceof ApiError && (error.status === 401 || error.code === 'NETWORK'))) throw error
    } finally {
      loaded.value = true
    }
  }

  async function login(input: authApi.LoginInput): Promise<void> {
    user.value = await authApi.login(input)
    sessionExpired.value = false
  }

  async function register(input: authApi.RegisterInput): Promise<void> {
    user.value = await authApi.register(input)
    sessionExpired.value = false
  }

  /** サーバーでのログアウトに失敗しても、画面ではログアウトした状態にする */
  async function logout(): Promise<void> {
    try {
      await authApi.logout()
    } catch {
      // Cookie が残っても、アクセストークンは15分で切れる（機能定義書 01 4.4）
    } finally {
      user.value = null
    }
  }

  /** プロフィールを編集したら、表示名を合わせる（S-6。#88） */
  function setDisplayName(displayName: string): void {
    if (user.value) user.value = { ...user.value, displayName }
  }

  /** トークンの出し直しもできなかったとき（api/client.ts から呼ばれる） */
  function markSessionExpired(): void {
    user.value = null
    sessionExpired.value = true
  }

  return { user, loaded, sessionExpired, ensureLoaded, login, register, logout, markSessionExpired, setDisplayName }
})
