<script setup lang="ts">
import { computed, ref } from 'vue'
import { ApiError } from '@/api/client'
import { createReply, type Reply } from '@/api/replies'
import GuardedButton from '@/components/GuardedButton.vue'
import { useToastStore } from '@/stores/toast'
import { countChars } from '@/utils/text'
import { REPLY_MAX, REPLY_WARN, replyError } from '@/validation/reply'

/**
 * 返信の入力欄（S-4。docs/画面設計.md 8章、docs/機能定義書/04_返信.md UC-8。#65）。
 * 入力するたびに残りの文字数と「返信」ボタンを押せるかを変える。送っているあいだは押せない（二度押しの防止）。
 * 返信できたら入力欄を空にし、作った返信と新しい返信数を親に知らせる。失敗したら入力した内容は残す
 */
const props = defineProps<{ reviewId: string }>()
const emit = defineEmits<{ created: [reply: Reply, replyCount: number]; gone: [] }>()

const toast = useToastStore()
const body = ref('')
const sending = ref(false)
/** サーバーが返した、本文の誤り（400） */
const serverError = ref('')

const remaining = computed(() => REPLY_MAX - countChars(body.value))
const counterClass = computed(() => (remaining.value < 0 ? 'over' : remaining.value <= REPLY_WARN ? 'warn' : ''))
const reason = computed(() => replyError(body.value))

async function submit(): Promise<void> {
  sending.value = true
  serverError.value = ''
  try {
    const { reply, replyCount } = await createReply(props.reviewId, body.value.trim())
    body.value = ''
    toast.show('返信しました')
    emit('created', reply, replyCount)
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      emit('gone')
    } else if (error instanceof ApiError && error.errors.body?.length) {
      serverError.value = error.errors.body[0] ?? ''
    } else {
      toast.show('返信できませんでした。もう一度お試しください', true)
    }
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <div class="card reply-form">
    <textarea
      id="reply-body"
      v-model="body"
      class="textarea"
      rows="3"
      placeholder="返信を入力"
      aria-label="返信を入力"
      :aria-invalid="serverError ? 'true' : undefined"
      :aria-describedby="serverError ? 'reply-body-error reply-body-counter' : 'reply-body-counter'"
      @input="serverError = ''"
    ></textarea>
    <p v-if="serverError" id="reply-body-error" class="field-error">{{ serverError }}</p>
    <div class="form-actions">
      <span id="reply-body-counter" class="counter" :class="counterClass">残り {{ remaining }}</span>
      <GuardedButton label="返信" :reason="reason" :busy="sending" @click="submit" />
    </div>
  </div>
</template>
