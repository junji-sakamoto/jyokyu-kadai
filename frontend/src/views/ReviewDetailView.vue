<script setup lang="ts">
import { ref, useTemplateRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ApiError } from '@/api/client'
import type { Reply } from '@/api/replies'
import { fetchReview, type Review } from '@/api/reviews'
import BackLink from '@/components/BackLink.vue'
import ReplyForm from '@/components/ReplyForm.vue'
import ReplyList from '@/components/ReplyList.vue'
import ReviewDialog from '@/components/ReviewDialog.vue'
import ReviewItem from '@/components/ReviewItem.vue'
import { useReviewActions } from '@/composables/useReviewActions'
import { useToastStore } from '@/stores/toast'

/**
 * S-4 レビュー詳細（docs/画面設計.md 8章、docs/機能定義書/02_読書レビューとタイムライン.md 4.5）。
 * 感想は全文、日時は正確な形で出す。下に返信の入力欄と一覧を置く（機能定義書 04。#65）。
 * 自分のレビューなら、直す・ステータスを変える・消すができる。消したらタイムラインへ移る（#49）
 */
const props = defineProps<{ id: string }>()

const state = ref<'loading' | 'ready' | 'notFound' | 'error'>('loading')
const review = ref<Review | null>(null)

/** 何回目の読み込みか。別のレビューへ続けて移ったとき、前の遅れた返事で画面を上書きしないため（#57） */
let loadSeq = 0

async function load(): Promise<void> {
  const seq = ++loadSeq
  state.value = 'loading'
  try {
    const loaded = await fetchReview(props.id)
    if (seq !== loadSeq) return
    review.value = loaded
    state.value = 'ready'
  } catch (error) {
    if (seq !== loadSeq) return
    // 消されたレビュー、ないレビュー、URL の誤り（サーバーは 404 を返す）
    state.value = error instanceof ApiError && error.status === 404 ? 'notFound' : 'error'
  }
}

const router = useRouter()
const actions = useReviewActions({
  replaced: (updated) => {
    review.value = updated
  },
  removed: () => {
    void router.push({ name: 'home' })
  },
  // 参考になったを押したら、ほかで消されていた（#61）
  gone: showNotFound,
})

/** 操作の途中で、ほかで消されていたと分かった（参考になった #61、返信 #65）。この画面に「見つかりません」と出す */
function showNotFound(): void {
  review.value = null
  state.value = 'notFound'
}

/** 返信と削除のあと、サーバーが返した新しい返信数に合わせる（画面全体は読み直さない。機能定義書 04 4.4） */
function setReplyCount(replyCount: number): void {
  if (review.value) review.value = { ...review.value, replyCount }
}

const toast = useToastStore()

/**
 * 返信を消そうとしたら、もうなかった（#69）。レビュー詳細を読み直し、一覧と返信数を今の状態にする。
 * レビューごと消されていれば、読み直した結果が「このレビューは見つかりません」になる（機能定義書 04 5章）
 */
async function onReplyStale(): Promise<void> {
  await load()
  if (state.value === 'ready') toast.show('この返信はすでに削除されています', true)
}

const replyList = useTemplateRef<InstanceType<typeof ReplyList>>('replyList')

/** 返信できたら、一覧の一番下に足し、返信数を合わせる（UC-8 の4） */
function onReplyCreated(reply: Reply, replyCount: number): void {
  replyList.value?.append(reply)
  setReplyCount(replyCount)
}

// 同じ画面のまま、別のレビューへ移ったときも読み直す
watch(() => props.id, load, { immediate: true })
</script>

<template>
  <section class="review-detail">
    <BackLink />
    <p v-if="state === 'loading'" class="list-footer" role="status">読み込み中…</p>
    <h1 v-else-if="state === 'notFound'" class="empty">このレビューは見つかりません</h1>
    <div v-else-if="state === 'error'" class="list-footer" role="alert">
      <p>レビューを読み込めませんでした</p>
      <button type="button" class="button" @click="load">再読み込み</button>
    </div>
    <template v-else-if="review">
      <ReviewItem
        :review="review"
        detail
        :busy="actions.pending.has(review.id)"
        @toggle-status="actions.toggleStatus"
        @edit="actions.openEdit"
        @remove="actions.remove"
        @helpful-change="actions.helpfulChanged"
        @gone="actions.gone"
      />
      <ReplyForm :key="`form-${review.id}`" :review-id="review.id" @created="onReplyCreated" @gone="showNotFound" />
      <ReplyList
        :key="`list-${review.id}`"
        ref="replyList"
        :review-id="review.id"
        @count="setReplyCount"
        @gone="showNotFound"
        @stale="onReplyStale"
      />
    </template>
    <ReviewDialog
      v-if="actions.dialog.value"
      :review="actions.dialog.value.review"
      @saved="actions.onSaved"
      @close="actions.closeDialog"
    />
  </section>
</template>
