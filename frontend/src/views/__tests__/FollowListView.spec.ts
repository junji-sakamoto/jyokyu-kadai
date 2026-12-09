// S-7 フォロー中・フォロワー一覧（docs/テスト設計/05_画面の部品.md FL-01〜05。docs/画面設計.md 11章、docs/機能定義書/06_プロフィール・本棚・フォロー.md 4.5）
import { render, screen, waitFor, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import { ApiError } from '@/api/client'
import * as usersApi from '@/api/users'
import type { FollowUser, FollowUserPage, Profile } from '@/api/users'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import { useAuthStore } from '@/stores/auth'
import FollowListView from '../FollowListView.vue'

vi.mock('@/api/users')

/** ログインしている人 */
const ME = { id: '1', username: 'yamada', displayName: '山田', email: 'yamada@example.com' }

const profile: Profile = {
  id: '2',
  username: 'suzuki',
  displayName: '鈴木花子',
  bio: null,
  createdAt: '2026-12-01T00:00:00.000Z',
  followingCount: 3,
  followerCount: 1,
  readingCount: 0,
  finishedCount: 0,
  followedByMe: false,
  followsMe: false,
}

const person = (id: number, over: Partial<FollowUser> = {}): FollowUser => ({
  id: String(id),
  username: `user${id}`,
  displayName: `読者${id}`,
  bio: null,
  followedByMe: false,
  followsMe: false,
  ...over,
})
const page = (items: FollowUser[], nextCursor: string | null = null): FollowUserPage => ({ items, nextCursor })
const networkError = () => new ApiError({ status: 0, code: 'NETWORK', detail: 'つながりません' })

/** IntersectionObserver のまね。見張っている部品が「見えた」ことにできる */
let observed: Element[] = []
let fire: () => void = () => {}
class FakeObserver {
  constructor(callback: IntersectionObserverCallback) {
    fire = () => callback(observed.map((target) => ({ isIntersecting: true, target }) as IntersectionObserverEntry), this as never)
  }
  observe(el: Element) {
    observed.push(el)
  }
  unobserve(el: Element) {
    observed = observed.filter((e) => e !== el)
  }
  disconnect() {
    observed = []
  }
}

async function setup(path = '/users/suzuki/following'): Promise<{ router: Router; user: ReturnType<typeof userEvent.setup> }> {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().user = ME
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: { template: '<p>タイムライン</p>' } },
      { path: '/users/:username', name: 'profile', component: { template: '<p>プロフィール</p>' } },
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
    ],
  })
  await router.push(path)
  await router.isReady()
  render({ template: '<RouterView />' }, { global: { plugins: [pinia, router] } })
  render(ConfirmDialog, { global: { plugins: [pinia] } })
  return { router, user: userEvent.setup() }
}

const rows = () => screen.queryAllByRole('listitem')
const row = (name: string) => rows().find((li) => li.textContent?.includes(name)) as HTMLElement
const tabs = () => screen.getByRole('navigation', { name: 'フォロー' })

describe('FollowListView（S-7）', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    observed = []
    vi.stubGlobal('IntersectionObserver', FakeObserver)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('FL-01 見出しは「（表示名）さん @ID」で、その人の S-5 へのリンク。1人ごとに表示名・@ID（S-5 へのリンク）、「フォローされています」、自己紹介、フォローボタン。自分にはボタンを出さない', async () => {
    vi.mocked(usersApi.fetchProfile).mockResolvedValue(profile)
    vi.mocked(usersApi.fetchFollowList).mockResolvedValue(
      page([
        person(3, { followsMe: true, followedByMe: true, bio: '日本の近代文学が好き。' }),
        person(4),
        person(1, { username: 'yamada', displayName: '山田' }),
      ]),
    )
    await setup()
    const heading = await screen.findByRole('heading', { level: 1 })
    expect(heading).toHaveTextContent('鈴木花子さん @suzuki')
    expect(within(heading).getByRole('link')).toHaveAttribute('href', '/users/suzuki')
    await waitFor(() => expect(rows()).toHaveLength(3))
    expect(usersApi.fetchFollowList).toHaveBeenCalledWith('suzuki', 'following', null)

    const first = row('読者3')
    expect(within(first).getByRole('link', { name: /^読者3\s*@user3$/ })).toHaveAttribute('href', '/users/user3')
    expect(within(first).getByText('フォローされています')).toBeInTheDocument()
    expect(within(first).getByText('日本の近代文学が好き。')).toBeInTheDocument()
    expect(within(first).getByRole('button', { name: 'フォロー中' })).toBeInTheDocument()
    expect(within(row('読者4')).queryByText('フォローされています')).not.toBeInTheDocument()
    expect(within(row('読者4')).getByRole('button', { name: 'フォロー' })).toBeInTheDocument()
    expect(within(row('山田')).queryByRole('button')).not.toBeInTheDocument()
  })

  it('FL-06 見出しと一覧の表示名のリンクには吹き出しを付ける。自分なら「自分のページ」（#122）', async () => {
    vi.mocked(usersApi.fetchProfile).mockResolvedValue(profile)
    vi.mocked(usersApi.fetchFollowList).mockResolvedValue(page([person(3), person(1, { username: 'yamada', displayName: '山田' })]))
    await setup()
    const heading = await screen.findByRole('heading', { level: 1 })
    expect(within(heading).getByRole('link')).toHaveAccessibleDescription('鈴木花子さんのページを開きます（フォローはここから）')
    await waitFor(() => expect(rows()).toHaveLength(2))
    expect(within(row('読者3')).getByRole('link')).toHaveAccessibleDescription('読者3さんのページを開きます（フォローはここから）')
    expect(within(row('山田')).getByRole('link')).toHaveAccessibleDescription('自分のページを開きます')
  })

  it('FL-02 開いたほうのタブに印（aria-current）。タブを押すと、そのタブで読み直す。空なら案内', async () => {
    vi.mocked(usersApi.fetchProfile).mockResolvedValue(profile)
    vi.mocked(usersApi.fetchFollowList).mockResolvedValue(page([]))
    const { router, user } = await setup('/users/suzuki/followers')
    expect(await screen.findByText('まだフォロワーはいません')).toBeInTheDocument()
    expect(within(tabs()).getByRole('link', { name: 'フォロワー' })).toHaveAttribute('aria-current', 'page')
    expect(within(tabs()).getByRole('link', { name: 'フォロー中' })).not.toHaveAttribute('aria-current')
    expect(usersApi.fetchFollowList).toHaveBeenCalledWith('suzuki', 'followers', null)

    await user.click(within(tabs()).getByRole('link', { name: 'フォロー中' }))
    expect(await screen.findByText('まだ誰もフォローしていません')).toBeInTheDocument()
    expect(router.currentRoute.value.fullPath).toBe('/users/suzuki/following')
    expect(usersApi.fetchFollowList).toHaveBeenLastCalledWith('suzuki', 'following', null)
    // 見出しは同じ人なので読み直さない
    expect(usersApi.fetchProfile).toHaveBeenCalledTimes(1)
  })

  it('FL-03 下の端が見えたら、続きの印で次を読んで足す。読めなかったら「再読み込み」。続きがなくても何も出さない', async () => {
    vi.mocked(usersApi.fetchProfile).mockResolvedValue(profile)
    vi.mocked(usersApi.fetchFollowList)
      .mockResolvedValueOnce(page([person(3)], 'c1'))
      .mockRejectedValueOnce(networkError())
      .mockResolvedValueOnce(page([person(4)]))
    const { user } = await setup()
    await waitFor(() => expect(rows()).toHaveLength(1))
    fire()
    expect(await screen.findByRole('button', { name: '再読み込み' })).toBeInTheDocument()
    expect(usersApi.fetchFollowList).toHaveBeenLastCalledWith('suzuki', 'following', 'c1')

    await user.click(screen.getByRole('button', { name: '再読み込み' }))
    await waitFor(() => expect(rows()).toHaveLength(2))
    expect(usersApi.fetchFollowList).toHaveBeenLastCalledWith('suzuki', 'following', 'c1')
    expect(screen.queryByText(/これ以上/)).not.toBeInTheDocument()
  })

  it('FL-04 いないユーザーは「このユーザーは見つかりません」。ほかの誤りは「読み込めませんでした」と「再読み込み」。どちらも一覧は読みに行かない', async () => {
    vi.mocked(usersApi.fetchProfile)
      .mockRejectedValueOnce(new ApiError({ status: 404, code: 'NOT_FOUND', detail: '見つかりません' }))
      .mockRejectedValueOnce(networkError())
      .mockResolvedValueOnce(profile)
    vi.mocked(usersApi.fetchFollowList).mockResolvedValue(page([person(3)]))
    await setup('/users/nobody/following')
    expect(await screen.findByText('このユーザーは見つかりません')).toBeInTheDocument()
    expect(usersApi.fetchFollowList).not.toHaveBeenCalled()
    document.body.innerHTML = ''

    const { user } = await setup()
    expect(await screen.findByText('読み込めませんでした')).toBeInTheDocument()
    expect(usersApi.fetchFollowList).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: '再読み込み' }))
    await waitFor(() => expect(rows()).toHaveLength(1))
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('鈴木花子さん')
    expect(usersApi.fetchFollowList).toHaveBeenCalledTimes(1)
  })

  it('FL-05 一覧のフォローボタンを押すと、その人の行だけ「フォロー中」になる', async () => {
    vi.mocked(usersApi.fetchProfile).mockResolvedValue(profile)
    vi.mocked(usersApi.fetchFollowList).mockResolvedValue(page([person(3), person(4)]))
    vi.mocked(usersApi.follow).mockResolvedValue({ following: true, followerCount: 5 })
    const { user } = await setup()
    await waitFor(() => expect(rows()).toHaveLength(2))
    await user.click(within(row('読者4')).getByRole('button', { name: 'フォロー' }))
    await waitFor(() => expect(within(row('読者4')).getByRole('button', { name: 'フォロー中' })).toBeInTheDocument())
    expect(within(row('読者3')).getByRole('button', { name: 'フォロー' })).toBeInTheDocument()
    expect(usersApi.follow).toHaveBeenCalledWith('user4')
  })
})
