<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import { RouterLink } from 'vue-router'
import type { Review } from '@/api/reviews'
import { formatDate, formatDateTime, formatFullDate, formatRelative } from '@/utils/datetime'

/**
 * レビューの表示（S-3、S-4、S-5 で共通。docs/画面設計.md 7章）。
 * detail：S-4 の形（書籍名は見出し、日時は正確な形、感想は全文）
 *
 * 後の段階で足すもの：写真（段階4）、「参考になった」のボタン（段階3。今は数だけ）、
 * 書いた人を押して S-5 を開く（段階5）、自分のレビューのボタン（段階2の③）
 */
const props = withDefaults(defineProps<{ review: Review; detail?: boolean }>(), { detail: false })

const detailLink = computed(() => ({ name: 'review', params: { id: props.review.id } }))
const createdText = computed(() =>
  props.detail ? formatDateTime(props.review.createdAt) : formatRelative(props.review.createdAt),
)
const finishedText = computed(() => {
  const at = props.review.finishedAt
  if (!at) return ''
  return props.detail ? formatFullDate(at) : formatDate(at)
})

/** 一覧では感想を5行までにし、はみ出したときだけ「…… 続きを読む」を出す（画面の幅で変わるので、測って決める） */
const bodyEl = useTemplateRef<HTMLParagraphElement>('body')
const clamped = ref(false)
let observer: ResizeObserver | undefined

function measure(): void {
  const el = bodyEl.value
  if (el) clamped.value = el.scrollHeight > el.clientHeight + 1
}

onMounted(() => {
  if (props.detail) return
  measure()
  if (typeof ResizeObserver !== 'undefined' && bodyEl.value) {
    observer = new ResizeObserver(measure)
    observer.observe(bodyEl.value)
  }
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <article class="card review">
    <div class="review-meta">
      <!-- 押して S-5 を開くのは、プロフィールの画面を作る段階5で足す -->
      <span class="user-name">
        <span class="display-name">{{ review.user.displayName }}</span>
        <span class="handle">@{{ review.user.username }}</span>
      </span>
      <span aria-hidden="true">・</span>
      <time :datetime="review.createdAt" :title="formatDateTime(review.createdAt)">{{ createdText }}</time>
      <template v-if="review.editedAt">
        <span aria-hidden="true">・</span>
        <span class="edited" :title="`最後に修正：${formatDateTime(review.editedAt)}`">編集済み</span>
      </template>
    </div>

    <div>
      <h1 v-if="detail" class="book-title">『{{ review.bookTitle }}』</h1>
      <RouterLink v-else :to="detailLink" class="book-title">『{{ review.bookTitle }}』</RouterLink>
      <span v-if="review.author" class="book-author">{{ review.author }}</span>
      <div class="rating-line">
        <span class="rating">
          <span class="stars" role="img" :aria-label="`星${review.rating}つ（5段階）`">{{
            '★'.repeat(review.rating) + '☆'.repeat(5 - review.rating)
          }}</span>
          <span class="stars-text" aria-hidden="true">星{{ review.rating }}つ</span>
        </span>
        <span v-if="review.status === 'READING'" class="badge badge-reading">読書中</span>
        <span v-else class="badge badge-finished">読了 {{ finishedText }}</span>
      </div>
    </div>

    <p ref="body" class="review-body" :class="{ clamp: !detail }">{{ review.body }}</p>
    <RouterLink v-if="!detail && clamped" :to="detailLink" class="read-more">…… 続きを読む</RouterLink>

    <div class="review-actions">
      <!-- 「参考になった」を押せるようにするのは段階3。それまでは数だけを出す -->
      <span class="action-static"><span aria-hidden="true">👍</span> 参考になった {{ review.helpfulCount }}</span>
      <span v-if="detail" class="action-static" :aria-label="`返信 ${review.replyCount}件`">
        <span aria-hidden="true">💬</span> {{ review.replyCount }}
      </span>
      <RouterLink v-else :to="detailLink" class="action" :aria-label="`返信 ${review.replyCount}件`">
        <span aria-hidden="true">💬</span> {{ review.replyCount }}
      </RouterLink>
    </div>
  </article>
</template>
