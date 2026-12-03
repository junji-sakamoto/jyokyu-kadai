<script setup lang="ts">
import { nextTick, onMounted, reactive, ref, useTemplateRef } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { ApiError } from '@/api/client'
import TextField from '@/components/TextField.vue'
import { useAuthStore } from '@/stores/auth'
import { safeRedirect } from '@/utils/redirect'
import { validateLogin } from '@/validation/auth'

/** S-1 ログイン画面（docs/画面設計.md 5章、docs/機能定義書/01_新規登録とログイン.md 3章 UC-2） */
const auth = useAuthStore()
const route = useRoute()
const router = useRouter()

const form = reactive({ email: '', password: '' })
const error = ref('')
const submitting = ref(false)
const emailField = useTemplateRef<InstanceType<typeof TextField>>('emailField')

// 画面に入ってから欄を選ぶ（組み立てた直後は、まだ画面に入っていないことがある）
onMounted(async () => {
  await nextTick()
  emailField.value?.focus()
})

async function submit(): Promise<void> {
  error.value = validateLogin(form)
  if (error.value) return
  submitting.value = true
  try {
    await auth.login({ email: form.email.trim(), password: form.password })
    await router.push(safeRedirect(route.query.redirect))
  } catch (e) {
    // まちがいのときも、つながらないときも、パスワードの欄を空にする
    form.password = ''
    error.value = e instanceof ApiError ? e.displayMessage : '処理できませんでした。もう一度お試しください'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <form class="card auth" novalidate @submit.prevent="submit">
    <h1>読書記録 SNS</h1>
    <p v-if="auth.sessionExpired" class="notice" role="status">ログインの期限が切れました。もう一度ログインしてください</p>
    <TextField id="login-email" ref="emailField" v-model="form.email" label="メールアドレス" type="email" autocomplete="username" />
    <TextField
      id="login-password"
      v-model="form.password"
      label="パスワード"
      type="password"
      autocomplete="current-password"
    />
    <p v-if="error" class="form-error" role="alert">{{ error }}</p>
    <button type="submit" class="button button-primary button-block" :disabled="submitting">ログイン</button>
    <p class="auth-switch">アカウントをお持ちでない方は<RouterLink to="/signup">新規登録</RouterLink></p>
  </form>
</template>
