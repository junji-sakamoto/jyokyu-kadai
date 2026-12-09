<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import { RouterLink } from 'vue-router'
import type { HelpfulState } from '@/api/helpfuls'
import type { Review } from '@/api/reviews'
import HelpfulButton from '@/components/HelpfulButton.vue'
import HoverHint from '@/components/HoverHint.vue'
import ReviewPhoto from '@/components/ReviewPhoto.vue'
import { useAuthStore } from '@/stores/auth'
import { formatDate, formatDateTime, formatFullDate, formatRelative } from '@/utils/datetime'
import { DETAIL_HINT, profileHint } from '@/utils/hints'

/**
 * レビューの表示（S-3、S-4、S-5 で共通。docs/画面設計.md 7章）。
 * detail：S-4 の形（書籍名は見出し、日時は正確な形、感想は全文）
 *
 * 写真があれば、書籍名・星の行の横（スマートフォンと S-4 では感想の上）に出す（#73）。
 * 書いた人の表示名と @ID は、押すとその人の S-5 を開くリンクにする（機能定義書 06 4.6）。
 * そのリンクと書籍名のリンクには、押すと何が起きるかの吹き出しを付ける（#122）。
 *
 * 「参考になった」はほかの人のレビューだけボタンにし、自分のレビューは数だけを出す（機能定義書 03 2章。#61）。
 * 付けた・取り消したあとの数と、レビューが消されていたことを親に知らせる
 *
 * 自分のレビューにだけ「読了にする／読書中に戻す」「編集」「削除」を出し、押したことを親に知らせる（#49）。
 * busy：送っているあいだは、そのボタンを押せなくする
 */
const props = withDefaults(defineProps<{ review: Review; detail?: boolean; busy?: boolean }>(), {
  detail: false,
  busy: false,
})
const emit = defineEmits<{
  'toggle-status': [review: Review]
  edit: [review: Review]
  remove: [review: Review]
  'helpful-change': [review: Review, state: HelpfulState]
  gone: [review: Review]
}>()

const auth = useAuthStore()
/** 画面で隠すだけ。直す・消すをしてよいかは、サーバーが必ず確かめる（機能定義書 02 4.9） */
const isMine = computed(() => auth.user?.id === props.review.user.id)

const detailLink = computed(() => ({ name: 'review', params: { id: props.review.id } }))
const profileLink = computed(() => ({ name: 'profile', params: { username: props.review.user.username } }))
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
      <!-- 押すと、書いた人の S-5 を開く（F-67。#88） -->
      <HoverHint v-slot="{ describedby }" placement="above" :text="profileHint(review.user.displayName, isMine)">
        <RouterLink :to="profileLink" class="user-name" :aria-describedby="describedby">
          <span class="display-name">{{ review.user.displayName }}</span>
          <span class="handle">@{{ review.user.username }}</span>
        </RouterLink>
      </HoverHint>
      <span aria-hidden="true">・</span>
      <time :datetime="review.createdAt" :title="formatDateTime(review.createdAt)">{{ createdText }}</time>
      <template v-if="review.editedAt">
        <span aria-hidden="true">・</span>
        <span class="edited" :title="`最後に修正：${formatDateTime(review.editedAt)}`">編集済み</span>
      </template>
    </div>

    <div class="review-head" :class="{ 'review-head-detail': detail }">
      <div class="review-head-text">
        <h1 v-if="detail" class="book-title">『{{ review.bookTitle }}』</h1>
        <HoverHint v-else v-slot="{ describedby }" :text="DETAIL_HINT">
          <RouterLink :to="detailLink" class="book-title" :aria-describedby="describedby">『{{ review.bookTitle }}』</RouterLink>
        </HoverHint>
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
      <ReviewPhoto v-if="review.photoUrl" :url="review.photoUrl" :book-title="review.bookTitle" :detail="detail" />
    </div>

    <p ref="body" class="review-body" :class="{ clamp: !detail }">{{ review.body }}</p>
    <RouterLink v-if="!detail && clamped" :to="detailLink" class="read-more">…… 続きを読む</RouterLink>

    <div class="review-actions">
      <span v-if="isMine" class="action-static" title="自分のレビューには付けられません">
        <span aria-hidden="true">👍</span> 参考になった {{ review.helpfulCount }}
      </span>
      <HelpfulButton
        v-else
        :review-id="review.id"
        :count="review.helpfulCount"
        :by-me="review.helpfulByMe"
        @update="(state) => emit('helpful-change', review, state)"
        @gone="emit('gone', review)"
      />
      <span v-if="detail" class="action-static" :aria-label="`返信 ${review.replyCount}件`">
        <span aria-hidden="true">💬</span> {{ review.replyCount }}
      </span>
      <RouterLink v-else :to="detailLink" class="action" :aria-label="`返信 ${review.replyCount}件`">
        <span aria-hidden="true">💬</span> {{ review.replyCount }}
      </RouterLink>
      <div v-if="isMine" class="owner-buttons">
        <button type="button" class="button button-small" :disabled="busy" @click="emit('toggle-status', review)">
          {{ review.status === 'READING' ? '読了にする' : '読書中に戻す' }}
        </button>
        <button type="button" class="button button-small" :disabled="busy" @click="emit('edit', review)">編集</button>
        <button type="button" class="button button-small text-danger" :disabled="busy" @click="emit('remove', review)">削除</button>
      </div>
    </div>
  </article>
</template>
