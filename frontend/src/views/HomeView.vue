<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { fetchTimeline, type Review, type TimelineTab } from '@/api/reviews'
import { fetchProfile } from '@/api/users'
import ReviewDialog from '@/components/ReviewDialog.vue'
import ReviewItem from '@/components/ReviewItem.vue'
import { useReviewActions } from '@/composables/useReviewActions'
import { REVIEW_FOCUS, usePagedList } from '@/composables/usePagedList'
import { useAuthStore } from '@/stores/auth'

/**
 * S-3 タイムライン（docs/画面設計.md 7章、docs/機能定義書/02_読書レビューとタイムライン.md UC-4）。
 * 新しい順に20件出し、下までスクロールすると次の20件を足す（4章「続きの読み込み」）。
 *
 * 上の「レビューを書く」で S-9 を開く。スマートフォンでは右下に浮かべた「✏」にする（7章。#49）。
 * 「全体」「フォロー中」のタブ（F-30）。選んだタブは URL に残す（/?tab=following。#90）
 */

const route = useRoute()
const auth = useAuthStore()

/** 今のタブ。URL の tab=following のときだけ「フォロー中」 */
const tab = computed<TimelineTab>(() => (route.query.tab === 'following' ? 'following' : 'all'))

const section = useTemplateRef<HTMLElement>('section')
const heading = useTemplateRef<HTMLHeadingElement>('heading')
const footer = useTemplateRef<HTMLElement>('footer')

/** 新しい順の一覧と、続きの読み込み（composables/usePagedList.ts） */
const list = usePagedList<Review>({
  fetchPage: (cursor) => fetchTimeline(cursor, tab.value),
  footer,
  section,
  heading,
  focusSelector: REVIEW_FOCUS,
})
const { state, moreState, items: reviews, nextCursor, loadFirst, retryMore } = list

/** 自分のレビューのボタンと S-9。投稿は一番上に足し、直したものはその場で書きかえ、消したものは外す */
const actions = useReviewActions({ created: list.prepend, replaced: list.replace, removed: list.remove })

/**
 * 「フォロー中」で誰もフォローしていないとき、自分のレビューの上に案内を出す（画面設計 7章）。
 * フォローしている人数は、自分のプロフィールで分かる。読めなかったら案内は出さない（一覧はそのまま使える）
 */
const followsNobody = ref(false)

async function checkFollowing(): Promise<void> {
  followsNobody.value = false
  const me = auth.user
  if (!me) return
  try {
    const profile = await fetchProfile(me.username)
    if (tab.value === 'following') followsNobody.value = profile.followingCount === 0
  } catch {
    // 案内を出さないだけにする
  }
}

// タブが変わったら読み直す（初めて開いたときも）
watch(
  tab,
  (current) => {
    void loadFirst()
    if (current === 'following') void checkFollowing()
    else followsNobody.value = false
  },
  { immediate: true },
)

const emptyText = computed(() =>
  tab.value === 'following' ? 'まだレビューはありません' : 'まだレビューはありません。最初のレビューを書いてみましょう',
)

/** タブの行き先。履歴は増やさない（replace） */
const tabLink = (target: TimelineTab) => (target === 'following' ? { name: 'home', query: { tab: 'following' } } : { name: 'home' })
</script>

<template>
  <section ref="section" class="timeline">
    <div class="timeline-top">
      <h1 ref="heading" class="page-title" tabindex="-1">タイムライン</h1>
      <button type="button" class="button button-primary" @click="actions.openCreate">レビューを書く</button>
    </div>

    <nav class="tabs" aria-label="タイムライン">
      <RouterLink :to="tabLink('all')" class="tab" :aria-current="tab === 'all' ? 'page' : undefined" replace>全体</RouterLink>
      <RouterLink :to="tabLink('following')" class="tab" :aria-current="tab === 'following' ? 'page' : undefined" replace
        >フォロー中</RouterLink
      >
    </nav>
    <p v-if="followsNobody && state === 'ready'" class="card hint">読書仲間をフォローすると、ここにレビューが表示されます</p>

    <p v-if="state === 'loading'" class="list-footer" role="status">読み込み中…</p>
    <div v-else-if="state === 'error'" class="list-footer" role="alert">
      <p>タイムラインを読み込めませんでした</p>
      <button type="button" class="button" @click="loadFirst">再読み込み</button>
    </div>
    <p v-else-if="reviews.length === 0" class="empty">{{ emptyText }}</p>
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
