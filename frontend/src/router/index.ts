import { createRouter, createWebHistory, type RouteLocationRaw, type RouteRecordRaw } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import FollowListView from '@/views/FollowListView.vue'
import HomeView from '@/views/HomeView.vue'
import LoginView from '@/views/LoginView.vue'
import ProfileEditView from '@/views/ProfileEditView.vue'
import ProfileView from '@/views/ProfileView.vue'
import ReviewDetailView from '@/views/ReviewDetailView.vue'
import SignupView from '@/views/SignupView.vue'

declare module 'vue-router' {
  interface RouteMeta {
    /** ログインしていない人だけが使う画面（ログイン、新規登録） */
    guestOnly?: boolean
  }
}

// 画面と URL の対応（docs/画面設計.md 1章）。画面は段階ごとに足す
export const routes: RouteRecordRaw[] = [
  // S-3 タイムライン
  { path: '/', name: 'home', component: HomeView },
  // S-4 レビュー詳細
  { path: '/reviews/:id', name: 'review', component: ReviewDetailView, props: true },
  // S-5 プロフィール（本棚）。選んだタブは ?shelf=finished（docs/画面設計.md 9章。#88）
  { path: '/users/:username', name: 'profile', component: ProfileView, props: true },
  // S-7 フォロー中・フォロワー一覧（docs/画面設計.md 11章。#90）
  {
    path: '/users/:username/following',
    name: 'following',
    component: FollowListView,
    props: (route) => ({ username: route.params.username, kind: 'following' }),
  },
  {
    path: '/users/:username/followers',
    name: 'followers',
    component: FollowListView,
    props: (route) => ({ username: route.params.username, kind: 'followers' }),
  },
  // S-6 プロフィール編集（自分のものだけ。docs/画面設計.md 10章）
  { path: '/settings/profile', name: 'profile-edit', component: ProfileEditView },
  { path: '/login', name: 'login', component: LoginView, meta: { guestOnly: true } },
  { path: '/signup', name: 'signup', component: SignupView, meta: { guestOnly: true } },
]

/**
 * ログインしていない人を止める（docs/機能定義書/01_新規登録とログイン.md 4.5）。
 * - ログインしていなければ、ログイン画面へ移し、開こうとしていた画面を覚える
 * - ログイン中にログイン・新規登録画面を開いたら、タイムラインへ
 */
export async function authGuard(to: {
  fullPath: string
  meta: { guestOnly?: boolean }
}): Promise<RouteLocationRaw | true> {
  const auth = useAuthStore()
  try {
    await auth.ensureLoaded()
  } catch {
    // サーバーのエラーで分からないときは、ログインしていないものとして進める
  }
  if (to.meta.guestOnly) return auth.user ? { name: 'home' } : true
  if (auth.user) return true
  return to.fullPath === '/' ? { name: 'login' } : { name: 'login', query: { redirect: to.fullPath } }
}

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
})
router.beforeEach(authGuard)

export default router
