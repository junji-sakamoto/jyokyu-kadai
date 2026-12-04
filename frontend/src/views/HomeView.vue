<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { fetchTimeline, type Review } from '@/api/reviews'
import ReviewDialog from '@/components/ReviewDialog.vue'
import ReviewItem from '@/components/ReviewItem.vue'
import { useReviewActions } from '@/composables/useReviewActions'

/**
 * S-3 タイムライン（docs/画面設計.md 7章、docs/機能定義書/02_読書レビューとタイムライン.md UC-4）。
 * 新しい順に20件出し、下までスクロールすると次の20件を足す（4章「続きの読み込み」）。
 *
 * 上の「レビューを書く」で S-9 を開く。スマートフォンでは右下に浮かべた「✏」にする（7章。#49）。
 * 後の段階で足すもの：「フォロー中」タブ（段階5）
 */

/** 初めの読み込みの状態 */
const state = ref<'loading' | 'ready' | 'error'>('loading')
/** 続きの読み込みの状態 */
const moreState = ref<'idle' | 'loading' | 'error'>('idle')
const reviews = ref<Review[]>([])
const nextCursor = ref<string | null>(null)

const section = useTemplateRef<HTMLElement>('section')
const heading = useTemplateRef<HTMLHeadingElement>('heading')

/**
 * 消したあと、押した「削除」ボタンがなくなるので、フォーカスがページの先頭へ戻ってしまう。
 * キーボードで使う人が迷わないよう、同じ位置に来たレビュー（なければ1つ前）の書籍名へ、
 * 1件もなくなったら見出しへ移す。送っているあいだにほかの部品へ移っていたら、動かさない（#51）
 */
async function focusAfterRemoval(index: number): Promise<void> {
  await nextTick()
  if (document.activeElement && document.activeElement !== document.body) return
  const titles = section.value?.querySelectorAll<HTMLElement>('article.review .book-title') ?? []
  const target = titles[Math.min(index, titles.length - 1)] ?? heading.value
  target?.focus()
}

/** 自分のレビューのボタンと S-9。投稿は一番上に足し、直したものはその場で書きかえ、消したものは外す */
const actions = useReviewActions({
  created: (review) => reviews.value.unshift(review),
  replaced: (review) => {
    const index = reviews.value.findIndex((r) => r.id === review.id)
    if (index >= 0) reviews.value[index] = review
  },
  removed: (review) => {
    const index = reviews.value.findIndex((r) => r.id === review.id)
    reviews.value = reviews.value.filter((r) => r.id !== review.id)
    void focusAfterRemoval(index)
  },
})

async function loadFirst(): Promise<void> {
  state.value = 'loading'
  try {
    const page = await fetchTimeline()
    reviews.value = page.items
    nextCursor.value = page.nextCursor
    moreState.value = 'idle'
    state.value = 'ready'
  } catch {
    state.value = 'error'
  }
}

async function loadMore(): Promise<void> {
  if (!nextCursor.value || moreState.value === 'loading') return
  moreState.value = 'loading'
  try {
    const page = await fetchTimeline(nextCursor.value)
    reviews.value.push(...page.items)
    nextCursor.value = page.nextCursor
    moreState.value = 'idle'
  } catch {
    moreState.value = 'error'
    return
  }
  recheckFooter()
}

/**
 * 一覧の下の端（footer）が見えたら、続きを読む。画面の下から 200px 手前で読み始める。
 * 読み終えても下の端がまだ見えているとき（画面が縦に長いとき）は、見張り直して続けて読む
 */
const footer = useTemplateRef<HTMLElement>('footer')
let observer: IntersectionObserver | undefined

function recheckFooter(): void {
  if (!observer || !footer.value) return
  observer.unobserve(footer.value)
  observer.observe(footer.value)
}

onMounted(() => {
  void loadFirst()
  if (typeof IntersectionObserver === 'undefined') return
  observer = new IntersectionObserver(
    (entries) => {
      // 読めなかったあとは、自動では読み直さない（「再読み込み」を押してもらう）
      if (entries.some((e) => e.isIntersecting) && moreState.value === 'idle') void loadMore()
    },
    { rootMargin: '0px 0px 200px 0px' },
  )
})

// 一覧の下の端は、初めの読み込みが終わってから出てくるので、出てきたら見張る
watch(footer, (el, old) => {
  if (old) observer?.unobserve(old)
  if (el) observer?.observe(el)
})

onBeforeUnmount(() => observer?.disconnect())

function retryMore(): void {
  moreState.value = 'idle'
  void loadMore()
}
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
