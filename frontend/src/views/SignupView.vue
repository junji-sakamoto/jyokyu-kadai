<script setup lang="ts">
import { nextTick, onMounted, reactive, ref, useTemplateRef } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { ApiError } from '@/api/client'
import TextField from '@/components/TextField.vue'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import { normalizeUsername, validateSignup, type SignupErrors, type SignupForm } from '@/validation/auth'

/** S-2 新規登録画面（docs/画面設計.md 6章、docs/機能定義書/01_新規登録とログイン.md 3章 UC-1） */
const auth = useAuthStore()
const toast = useToastStore()
const router = useRouter()

const form = reactive<SignupForm>({ email: '', password: '', confirm: '', username: '' })
const errors = ref<SignupErrors>({})
const formError = ref('')
const submitting = ref(false)

/** 欄の並び順（最初のエラーの欄を選ぶため） */
const ORDER: (keyof SignupForm)[] = ['email', 'password', 'confirm', 'username']
const fields = {
  email: useTemplateRef<InstanceType<typeof TextField>>('email'),
  password: useTemplateRef<InstanceType<typeof TextField>>('password'),
  confirm: useTemplateRef<InstanceType<typeof TextField>>('confirm'),
  username: useTemplateRef<InstanceType<typeof TextField>>('username'),
}

// 画面に入ってから欄を選ぶ（組み立てた直後は、まだ画面に入っていないことがある）
onMounted(async () => {
  await nextTick()
  fields.email.value?.focus()
})

/** 問題のある最初の欄を選んだ状態にする（docs/画面設計.md 13章） */
async function focusFirstError(): Promise<void> {
  await nextTick()
  const first = ORDER.find((key) => errors.value[key])
  if (first) fields[first].value?.focus()
}

async function submit(): Promise<void> {
  formError.value = ''
  errors.value = validateSignup(form)
  if (Object.keys(errors.value).length > 0) {
    await focusFirstError()
    return
  }
  submitting.value = true
  try {
    await auth.register({ email: form.email.trim(), password: form.password, username: normalizeUsername(form.username) })
    toast.show('アカウントを作りました')
    await router.push('/')
  } catch (e) {
    form.password = ''
    form.confirm = ''
    if (e instanceof ApiError && Object.keys(e.errors).length > 0) {
      // サーバーの項目ごとのエラー（重なりなど）を、その欄の下に出す
      errors.value = Object.fromEntries(
        ORDER.filter((key) => e.errors[key]?.length).map((key) => [key, e.errors[key]?.[0]]),
      ) as SignupErrors
      await focusFirstError()
    } else {
      formError.value = e instanceof ApiError ? e.displayMessage : '処理できませんでした。もう一度お試しください'
    }
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <form class="card auth" novalidate @submit.prevent="submit">
    <h1>新規登録</h1>
    <TextField id="signup-email" ref="email" v-model="form.email" label="メールアドレス" type="email" autocomplete="email" :error="errors.email" />
    <TextField
      id="signup-password"
      ref="password"
      v-model="form.password"
      label="パスワード"
      type="password"
      autocomplete="new-password"
      :error="errors.password"
    />
    <TextField
      id="signup-confirm"
      ref="confirm"
      v-model="form.confirm"
      label="パスワード（確認）"
      type="password"
      autocomplete="new-password"
      :error="errors.confirm"
    />
    <TextField
      id="signup-username"
      ref="username"
      v-model="form.username"
      label="ユーザー名（@ID。あとから変えられません）"
      autocomplete="username"
      :error="errors.username"
    />
    <p v-if="formError" class="form-error" role="alert">{{ formError }}</p>
    <button type="submit" class="button button-primary button-block" :disabled="submitting">登録する</button>
    <p class="auth-switch">アカウントをお持ちの方は<RouterLink to="/login">ログイン</RouterLink></p>
  </form>
</template>
