<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { ApiError } from '@/api/client'
import type { Review } from '@/api/reviews'
import { fetchProfile, fetchShelf, type FollowState, type Profile, type Shelf } from '@/api/users'
import BackLink from '@/components/BackLink.vue'
import FollowButton from '@/components/FollowButton.vue'
import ReviewDialog from '@/components/ReviewDialog.vue'
import ReviewItem from '@/components/ReviewItem.vue'
import { useReviewActions } from '@/composables/useReviewActions'
import { REVIEW_FOCUS, usePagedList } from '@/composables/usePagedList'
import { useAuthStore } from '@/stores/auth'
import { formatYearMonth } from '@/utils/datetime'

/**
 * S-5 プロフィール（本棚）（docs/画面設計.md 9章、docs/機能定義書/06_プロフィール・本棚・フォロー.md 4.1・4.2）。
 * 上にプロフィール、下に「読書中」「読了」のタブと、そのタブのレビューを20件ずつ出す。
 * 選んだタブは URL に残す（?shelf=finished）。タブを選んでいなければ「読書中」、ただし読書中が0件で読了が1件以上なら「読了」。
 * 自分のレビューは、S-3 と同じく直す・ステータスを変える・消すができる。
 * 他人にはフォローボタンを出し、フォロー数・フォロワー数は S-7 へのリンクにする（#90）
 */
const props = defineProps<{ username: string }>()

const auth = useAuthStore()
const route = useRoute()

const profileState = ref<'loading' | 'ready' | 'notFound' | 'error'>('loading')
const profile = ref<Profile | null>(null)

const isMine = computed(() => profile.value !== null && profile.value.id === auth.user?.id)

/** URL で選んだタブ（なければ null） */
const requestedShelf = computed<Shelf | null>(() => {
  const value = route.query.shelf
  return value === 'reading' || value === 'finished' ? value : null
})

/**
 * 今出しているタブ。読み込むときに決める（あとで件数が変わっても、出しているタブは変えない。
 * 例：「読書中」の最後の1冊を読了にしても、そのまま「読書中」のタブに「読書中の本はありません」と出す）
 */
const shelf = ref<Shelf>('reading')

function chooseShelf(): void {
  const p = profile.value
  shelf.value = requestedShelf.value ?? (p && p.readingCount === 0 && p.finishedCount > 0 ? 'finished' : 'reading')
}

const section = useTemplateRef<HTMLElement>('section')
const heading = useTemplateRef<HTMLHeadingElement>('heading')
const footer = useTemplateRef<HTMLElement>('footer')

const list = usePagedList<Review>({
  fetchPage: (cursor) => fetchShelf(props.username, shelf.value, cursor),
  footer,
  section,
  heading,
  focusSelector: REVIEW_FOCUS,
})
const { state, moreState, items: reviews, nextCursor, retryMore } = list

/** フォローボタンが変えた状態を、ボタンとフォロワー数に写す */
function followChanged(next: FollowState): void {
  const p = profile.value
  if (!p) return
  p.followedByMe = next.following
  p.followerCount = next.followerCount
}

/** タブの件数を1つ増やす・減らす（ステータスを変えた、消したとき） */
function addCount(status: Review['status'], delta: number): void {
  const p = profile.value
  if (!p) return
  if (status === 'READING') p.readingCount += delta
  else p.finishedCount += delta
}

const STATUS_OF: Record<Shelf, Review['status']> = { reading: 'READING', finished: 'FINISHED' }

/**
 * 自分のレビューのボタンと S-9。ステータスが変わったら、今のタブには合わないので一覧から外し、件数を合わせる
 * （例：「読書中」のタブで読了にしたら、そのレビューは「読了」のタブへ移る）
 */
const actions = useReviewActions({
  replaced: (review) => {
    const before = reviews.value.find((r) => r.id === review.id)
    if (before && before.status !== review.status) {
      addCount(before.status, -1)
      addCount(review.status, 1)
    }
    if (review.status === STATUS_OF[shelf.value]) list.replace(review)
    else list.remove(review)
  },
  removed: (review) => {
    addCount(review.status, -1)
    list.remove(review)
  },
})

/** 何回目のプロフィールの読み込みか。別の人の本棚へ続けて移ったとき、前の遅れた返事で画面を上書きしないため */
let seq = 0

/** プロフィールを読み、そのあとタブのレビューを読む */
async function load(): Promise<void> {
  const mine = ++seq
  profileState.value = 'loading'
  try {
    const loaded = await fetchProfile(props.username)
    if (mine !== seq) return
    profile.value = loaded
    profileState.value = 'ready'
    chooseShelf()
  } catch (error) {
    if (mine !== seq) return
    profileState.value = error instanceof ApiError && error.status === 404 ? 'notFound' : 'error'
    return
  }
  await list.loadFirst()
}

// 別の人の本棚へ移ったら全部を、タブだけ変えたらレビューだけを読み直す
watch(
  () => props.username,
  () => void load(),
  { immediate: true },
)
watch(requestedShelf, () => {
  if (profileState.value !== 'ready') return
  chooseShelf()
  void list.loadFirst()
})

/** タブの行き先。選んだタブは URL に残す（読み込み直しても同じタブを開く）。履歴は増やさない（replace） */
function shelfLink(target: Shelf) {
  return { name: 'profile', params: { username: props.username }, query: { shelf: target } }
}

const emptyText = computed(() => (shelf.value === 'finished' ? '読了した本はありません' : '読書中の本はありません'))

</script>

<template>
  <section ref="section" class="profile-page">
    <BackLink />

    <p v-if="profileState === 'loading'" class="list-footer" role="status">読み込み中…</p>
    <div v-else-if="profileState === 'notFound'" class="card">
      <p class="empty">このユーザーは見つかりません</p>
    </div>
    <div v-else-if="profileState === 'error'" class="list-footer" role="alert">
      <p>読み込めませんでした</p>
      <button type="button" class="button" @click="load">再読み込み</button>
    </div>
    <template v-else-if="profile">
      <div class="card profile">
        <div class="profile-head">
          <div class="profile-who">
            <h1 ref="heading" class="profile-name" tabindex="-1">{{ profile.displayName }}</h1>
            <span class="handle">@{{ profile.username }}</span>
            <span v-if="profile.followsMe" class="followed-by">フォローされています</span>
          </div>
          <RouterLink v-if="isMine" :to="{ name: 'profile-edit' }" class="button button-small">プロフィールを編集</RouterLink>
          <FollowButton
            v-else
            :username="profile.username"
            :display-name="profile.displayName"
            :following="profile.followedByMe"
            :follower-count="profile.followerCount"
            @update="followChanged"
          />
        </div>
        <p v-if="profile.bio" class="profile-bio">{{ profile.bio }}</p>
        <p class="hint">{{ formatYearMonth(profile.createdAt) }}から利用しています</p>
        <div class="profile-stats">
          <RouterLink :to="{ name: 'following', params: { username: profile.username } }"
            ><strong>{{ profile.followingCount }}</strong> フォロー中</RouterLink
          >
          <RouterLink :to="{ name: 'followers', params: { username: profile.username } }"
            ><strong>{{ profile.followerCount }}</strong> フォロワー</RouterLink
          >
          <span>読了 <strong>{{ profile.finishedCount }}</strong>冊</span>
        </div>
      </div>

      <nav class="tabs" aria-label="本棚">
        <RouterLink
          :to="shelfLink('reading')"
          class="tab"
          :aria-current="shelf === 'reading' ? 'page' : undefined"
          replace
          >読書中 {{ profile.readingCount }}</RouterLink
        >
        <RouterLink
          :to="shelfLink('finished')"
          class="tab"
          :aria-current="shelf === 'finished' ? 'page' : undefined"
          replace
          >読了 {{ profile.finishedCount }}</RouterLink
        >
      </nav>

      <p v-if="state === 'loading'" class="list-footer" role="status">読み込み中…</p>
      <div v-else-if="state === 'error'" class="list-footer" role="alert">
        <p>読み込めませんでした</p>
        <button type="button" class="button" @click="list.loadFirst">再読み込み</button>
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
    </template>

    <ReviewDialog
      v-if="actions.dialog.value"
      :review="actions.dialog.value.review"
      @saved="actions.onSaved"
      @close="actions.closeDialog"
    />
  </section>
</template>
