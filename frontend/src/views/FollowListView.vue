<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { ApiError } from '@/api/client'
import { fetchFollowList, fetchProfile, type FollowList, type FollowState, type FollowUser, type Profile } from '@/api/users'
import BackLink from '@/components/BackLink.vue'
import FollowButton from '@/components/FollowButton.vue'
import HoverHint from '@/components/HoverHint.vue'
import { usePagedList } from '@/composables/usePagedList'
import { useAuthStore } from '@/stores/auth'
import { profileHint } from '@/utils/hints'

/**
 * S-7 フォロー中・フォロワー一覧（docs/画面設計.md 11章、docs/機能定義書/06_プロフィール・本棚・フォロー.md 4.5）。
 * /users/{@ID}/following はその人がフォローしている人、/users/{@ID}/followers はその人をフォローしている人。
 * フォローした日の新しい順に20人ずつ出し、下までスクロールすると続きを読む。
 * 見出しの表示名はプロフィールを読んで出す。いない人なら「このユーザーは見つかりません」。
 * 一覧はプロフィールを読めてから読む（いない人の一覧を読みに行かない）
 */
const props = defineProps<{ username: string; kind: FollowList }>()

const auth = useAuthStore()

const profileState = ref<'loading' | 'ready' | 'notFound' | 'error'>('loading')
const profile = ref<Profile | null>(null)

const footer = useTemplateRef<HTMLElement>('footer')
const list = usePagedList<FollowUser>({
  fetchPage: (cursor) => fetchFollowList(props.username, props.kind, cursor),
  footer,
})
const { state, moreState, items: users, retryMore } = list

/** 何回目のプロフィールの読み込みか。別の人の一覧へ続けて移ったとき、前の遅れた返事で見出しを上書きしないため */
let seq = 0

async function load(): Promise<void> {
  const mine = ++seq
  profileState.value = 'loading'
  try {
    const loaded = await fetchProfile(props.username)
    if (mine !== seq) return
    profile.value = loaded
    profileState.value = 'ready'
  } catch (error) {
    if (mine !== seq) return
    profileState.value = error instanceof ApiError && error.status === 404 ? 'notFound' : 'error'
    return
  }
  void list.loadFirst()
}

// 別の人へ移ったらプロフィールから読み直す。見出しはタブを変えても同じなので、タブだけなら一覧だけ読む
watch(
  () => props.username,
  () => void load(),
  { immediate: true },
)
watch(
  () => props.kind,
  () => {
    if (profileState.value === 'ready') void list.loadFirst()
  },
)

/** フォローボタンが変えた状態を、その人の行に写す */
function followChanged(user: FollowUser, next: FollowState): void {
  user.followedByMe = next.following
}

const emptyText = computed(() => (props.kind === 'following' ? 'まだ誰もフォローしていません' : 'まだフォロワーはいません'))

const profileLink = (username: string) => ({ name: 'profile', params: { username } })
</script>

<template>
  <section class="follow-page">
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
      <h1 class="page-title">
        <HoverHint v-slot="{ describedby }" placement="above" :text="profileHint(profile.displayName, profile.id === auth.user?.id)">
          <RouterLink :to="profileLink(profile.username)" class="user-name" :aria-describedby="describedby"
            ><span class="display-name">{{ profile.displayName }}さん</span> <span class="handle">@{{ profile.username }}</span></RouterLink
          >
        </HoverHint>
      </h1>

      <nav class="tabs" aria-label="フォロー">
        <RouterLink
          :to="{ name: 'following', params: { username: profile.username } }"
          class="tab"
          :aria-current="kind === 'following' ? 'page' : undefined"
          replace
          >フォロー中</RouterLink
        >
        <RouterLink
          :to="{ name: 'followers', params: { username: profile.username } }"
          class="tab"
          :aria-current="kind === 'followers' ? 'page' : undefined"
          replace
          >フォロワー</RouterLink
        >
      </nav>

      <p v-if="state === 'loading'" class="list-footer" role="status">読み込み中…</p>
      <div v-else-if="state === 'error'" class="list-footer" role="alert">
        <p>読み込めませんでした</p>
        <button type="button" class="button" @click="list.loadFirst">再読み込み</button>
      </div>
      <p v-else-if="users.length === 0" class="empty">{{ emptyText }}</p>
      <template v-else>
        <ul class="card user-list">
          <li v-for="user in users" :key="user.id" class="user-row">
            <div class="user-row-main">
              <div>
                <HoverHint v-slot="{ describedby }" placement="above" :text="profileHint(user.displayName, user.id === auth.user?.id)">
                  <RouterLink :to="profileLink(user.username)" class="user-name" :aria-describedby="describedby"
                    ><span class="display-name">{{ user.displayName }}</span> <span class="handle">@{{ user.username }}</span></RouterLink
                  >
                </HoverHint>
                <span v-if="user.followsMe" class="followed-by">フォローされています</span>
              </div>
              <p v-if="user.bio" class="user-row-bio">{{ user.bio }}</p>
            </div>
            <FollowButton
              v-if="user.id !== auth.user?.id"
              :username="user.username"
              :display-name="user.displayName"
              :following="user.followedByMe"
              @update="(next) => followChanged(user, next)"
            />
          </li>
        </ul>
        <div ref="footer" class="list-footer" aria-live="polite">
          <template v-if="moreState === 'loading'">読み込み中…</template>
          <template v-else-if="moreState === 'error'">
            <p>読み込めませんでした</p>
            <button type="button" class="button" @click="retryMore">再読み込み</button>
          </template>
          <!-- 続きがなくても何も出さない（枠の終わりで最後とわかる。画面設計 4章） -->
        </div>
      </template>
    </template>
  </section>
</template>
