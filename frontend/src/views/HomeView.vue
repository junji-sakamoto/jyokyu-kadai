<script setup lang="ts">
import { onMounted, useTemplateRef } from 'vue'
import { fetchTimeline } from '@/api/reviews'
import ReviewDialog from '@/components/ReviewDialog.vue'
import ReviewItem from '@/components/ReviewItem.vue'
import { useReviewActions } from '@/composables/useReviewActions'
import { useReviewList } from '@/composables/useReviewList'

/**
 * S-3 タイムライン（docs/画面設計.md 7章、docs/機能定義書/02_読書レビューとタイムライン.md UC-4）。
 * 新しい順に20件出し、下までスクロールすると次の20件を足す（4章「続きの読み込み」）。
 *
 * 上の「レビューを書く」で S-9 を開く。スマートフォンでは右下に浮かべた「✏」にする（7章。#49）。
 * 後の段階で足すもの：「フォロー中」タブ（段階5）
 */

const section = useTemplateRef<HTMLElement>('section')
const heading = useTemplateRef<HTMLHeadingElement>('heading')
const footer = useTemplateRef<HTMLElement>('footer')

/** 新しい順の一覧と、続きの読み込み（composables/useReviewList.ts） */
const list = useReviewList({ fetchPage: (cursor) => fetchTimeline(cursor), footer, section, heading })
const { state, moreState, reviews, nextCursor, loadFirst, retryMore } = list

/** 自分のレビューのボタンと S-9。投稿は一番上に足し、直したものはその場で書きかえ、消したものは外す */
const actions = useReviewActions({ created: list.prepend, replaced: list.replace, removed: list.remove })

onMounted(() => {
  void loadFirst()
})
</script>

<template>
  <section ref="section" class="timeline">
    <div class="timeline-top">
      <h1 ref="heading" class="page-title" tabindex="-1">タイムライン</h1>
      <button type="button" class="button button-primary" @click="actions.openCreate">レビューを書く</button>
    </div>

    <p v-if="state === 'loading'" class="list-footer" role="status">読み込み中…</p>
    <div v-else-if="state === 'error'" class="list-footer" role="alert">
      <p>タイムラインを読み込めませんでした</p>
      <button type="button" class="button" @click="loadFirst">再読み込み</button>
    </div>
    <p v-else-if="reviews.length === 0" class="empty">まだレビューはありません。最初のレビューを書いてみましょう</p>
    <template v-else>
      <ReviewItem
        v-for="review in reviews"
        :key="review.id"
        :review="review"
        :busy="actions.pending.has(review.id)"
        @toggle-status="actions.toggleStatus"
        @edit="actions.openEdit"
        @remove="actions.remove"
        @helpful-change="actions.helpfulChanged"
        @gone="actions.gone"
      />
      <div ref="footer" class="list-footer" aria-live="polite">
        <template v-if="moreState === 'loading'">読み込み中…</template>
        <template v-else-if="moreState === 'error'">
          <p>読み込めませんでした</p>
          <button type="button" class="button" @click="retryMore">再読み込み</button>
        </template>
        <template v-else-if="nextCursor === null">これ以上のレビューはありません</template>
      </div>
    </template>

    <!-- スマートフォンの幅だけ出す（main.css）。読み上げの名前は「レビューを書く」 -->
    <button type="button" class="fab" aria-label="レビューを書く" @click="actions.openCreate">
      <span aria-hidden="true">✏</span>
    </button>
    <ReviewDialog
      v-if="actions.dialog.value"
      :review="actions.dialog.value.review"
      @saved="actions.onSaved"
      @close="actions.closeDialog"
    />
  </section>
</template>
