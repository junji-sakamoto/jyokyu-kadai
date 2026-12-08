<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref, useTemplateRef } from 'vue'
import { useRouter } from 'vue-router'
import { ApiError } from '@/api/client'
import { fetchProfile, updateProfile } from '@/api/users'
import TextField from '@/components/TextField.vue'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import { countChars } from '@/utils/text'
import { BIO_MAX, BIO_WARN, validateProfile, type ProfileErrors } from '@/validation/profile'

/**
 * S-6 プロフィール編集（docs/画面設計.md 10章、docs/機能定義書/06_プロフィール・本棚・フォロー.md 4.3）。
 * 自分の表示名と自己紹介を変える。@ID とメールアドレスは変えられないので、参考として出すだけ。
 * 保存できたら自分の S-5 へ戻り、お知らせに「プロフィールを保存しました」と出す
 */
const auth = useAuthStore()
const toast = useToastStore()
const router = useRouter()

const state = ref<'loading' | 'ready' | 'error'>('loading')
const form = reactive({ displayName: '', bio: '' })
const errors = ref<ProfileErrors>({})
const saving = ref(false)

const nameField = useTemplateRef<InstanceType<typeof TextField>>('nameField')
const bioField = useTemplateRef<HTMLTextAreaElement>('bioField')

const remaining = computed(() => BIO_MAX - countChars(form.bio))
const counterClass = computed(() => (remaining.value < 0 ? 'over' : remaining.value <= BIO_WARN ? 'warn' : ''))

/** 自己紹介は、ほかの人も読むプロフィールの値から入れる（ストアには表示名しかないため） */
async function load(): Promise<void> {
  const me = auth.user
  if (!me) return
  state.value = 'loading'
  try {
    const profile = await fetchProfile(me.username)
    form.displayName = profile.displayName
    form.bio = profile.bio ?? ''
    state.value = 'ready'
  } catch {
    state.value = 'error'
  }
}

onMounted(() => {
  void load()
})

/** 自分の S-5 へ戻る */
function backToProfile(): Promise<unknown> {
  return router.push({ name: 'profile', params: { username: auth.user?.username ?? '' } })
}

async function focusFirstError(): Promise<void> {
  await nextTick()
  if (errors.value.displayName) nameField.value?.focus()
  else if (errors.value.bio) bioField.value?.focus()
}

async function save(): Promise<void> {
  if (saving.value) return
  errors.value = validateProfile(form)
  if (errors.value.displayName || errors.value.bio) {
    await focusFirstError()
    return
  }
  saving.value = true
  try {
    const saved = await updateProfile({ displayName: form.displayName.trim(), bio: form.bio.trim() })
    auth.setDisplayName(saved.displayName)
    toast.show('プロフィールを保存しました')
    await backToProfile()
  } catch (e) {
    if (e instanceof ApiError && (e.errors.displayName?.length || e.errors.bio?.length)) {
      // サーバーの項目ごとのエラーを、その欄の下に出す
      errors.value = { displayName: e.errors.displayName?.[0], bio: e.errors.bio?.[0] }
      await focusFirstError()
    } else {
      // 入力した内容は残す（機能定義書 06 5章）
      toast.show('保存できませんでした。もう一度お試しください', true)
    }
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <section class="profile-edit">
    <h1 class="page-title">プロフィールを編集</h1>

    <p v-if="state === 'loading'" class="list-footer" role="status">読み込み中…</p>
    <div v-else-if="state === 'error'" class="list-footer" role="alert">
      <p>読み込めませんでした</p>
      <button type="button" class="button" @click="load">再読み込み</button>
    </div>
    <form v-else class="card" novalidate @submit.prevent="save">
      <TextField
        id="profile-display-name"
        ref="nameField"
        v-model="form.displayName"
        label="表示名"
        autocomplete="nickname"
        required
        :error="errors.displayName"
      />

      <div class="field">
        <label for="profile-bio">自己紹介</label>
        <textarea
          id="profile-bio"
          ref="bioField"
          v-model="form.bio"
          class="textarea"
          rows="4"
          :aria-invalid="errors.bio ? 'true' : undefined"
          :aria-describedby="errors.bio ? 'profile-bio-error profile-bio-counter' : 'profile-bio-counter'"
        ></textarea>
        <p v-if="errors.bio" id="profile-bio-error" class="field-error">{{ errors.bio }}</p>
      </div>
      <div class="form-actions">
        <span id="profile-bio-counter" class="counter" :class="counterClass">残り {{ remaining }}</span>
      </div>

      <dl class="profile-fixed">
        <dt>@ID</dt>
        <dd>@{{ auth.user?.username }}</dd>
        <dt>メールアドレス</dt>
        <dd>{{ auth.user?.email }}</dd>
      </dl>
      <p class="hint">@ID とメールアドレスは変えられません</p>

      <div class="dialog-buttons">
        <button type="button" class="button" :disabled="saving" @click="backToProfile">キャンセル</button>
        <button type="submit" class="button button-primary" :disabled="saving">保存</button>
      </div>
    </form>
  </section>
</template>
