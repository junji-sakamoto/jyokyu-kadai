<script setup lang="ts">
import { ref, watch } from 'vue'
import { ApiError } from '@/api/client'
import { fetchReview, type Review } from '@/api/reviews'
import BackLink from '@/components/BackLink.vue'
import ReviewItem from '@/components/ReviewItem.vue'

/**
 * S-4 レビュー詳細（docs/画面設計.md 8章、docs/機能定義書/02_読書レビューとタイムライン.md 4.5）。
 * 感想は全文、日時は正確な形で出す。返信の入力欄と一覧は段階3で足す
 */
const props = defineProps<{ id: string }>()

const state = ref<'loading' | 'ready' | 'notFound' | 'error'>('loading')
const review = ref<Review | null>(null)

async function load(): Promise<void> {
  state.value = 'loading'
  try {
    review.value = await fetchReview(props.id)
    state.value = 'ready'
  } catch (error) {
    // 消されたレビュー、ないレビュー、URL の誤り（サーバーは 404 を返す）
    state.value = error instanceof ApiError && error.status === 404 ? 'notFound' : 'error'
  }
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
    <ReviewItem v-else-if="review" :review="review" detail />
  </section>
</template>
