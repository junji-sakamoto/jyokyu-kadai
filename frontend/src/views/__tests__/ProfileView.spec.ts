// S-5 プロフィール（本棚）（docs/テスト設計/05_画面の部品.md PV-01〜12。docs/画面設計.md 9章、docs/機能定義書/06_プロフィール・本棚・フォロー.md 4.1・4.2）
import { render, screen, waitFor, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import { ApiError } from '@/api/client'
import * as reviewsApi from '@/api/reviews'
import type { Review, ReviewPage } from '@/api/reviews'
import * as usersApi from '@/api/users'
import type { Profile } from '@/api/users'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import ProfileView from '../ProfileView.vue'

vi.mock('@/api/users')
vi.mock('@/api/reviews')
vi.mock('@/api/helpfuls')

/** ログインしている人 */
const ME = { id: '1', username: 'yamada', displayName: '山田', email: 'yamada@example.com' }

const profile = (over: Partial<Profile> = {}): Profile => ({
  id: '2',
  username: 'suzuki',
  displayName: '鈴木花子',
  bio: '技術書を中心に読んでいます。\n小説も少し。',
  createdAt: '2026-11-30T15:00:00.000Z',
  followingCount: 2,
  followerCount: 10,
  readingCount: 2,
  finishedCount: 12,
  followedByMe: false,
  followsMe: true,
  ...over,
})

const review = (id: number, over: Partial<Review> = {}): Review => ({
  id: String(id),
  user: { id: '2', username: 'suzuki', displayName: '鈴木花子' },
  bookTitle: `本${id}`,
  author: null,
  rating: 3,
  status: 'READING',
  body: '感想',
  photoUrl: null,
  helpfulCount: 0,
  helpfulByMe: false,
  replyCount: 0,
  finishedAt: null,
  createdAt: '2026-12-04T00:00:00.000Z',
  editedAt: null,
  ...over,
})
const page = (items: Review[], nextCursor: string | null = null): ReviewPage => ({ items, nextCursor })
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

async function setup(path = '/users/suzuki'): Promise<{ router: Router; user: ReturnType<typeof userEvent.setup> }> {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().user = ME
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: { template: '<p>タイムライン</p>' } },
      { path: '/reviews/:id', name: 'review', component: { template: '<p>詳細</p>' } },
      { path: '/users/:username', name: 'profile', component: ProfileView, props: true },
      { path: '/settings/profile', name: 'profile-edit', component: { template: '<p>編集</p>' } },
      { path: '/users/:username/following', name: 'following', component: { template: '<p>フォロー中の一覧</p>' } },
      { path: '/users/:username/followers', name: 'followers', component: { template: '<p>フォロワーの一覧</p>' } },
    ],
  })
  await router.push(path)
  await router.isReady()
  render({ template: '<RouterView />' }, { global: { plugins: [pinia, router] } })
  render(ConfirmDialog, { global: { plugins: [pinia] } })
  return { router, user: userEvent.setup() }
}

const titles = () => screen.queryAllByRole('link', { name: /^『.+』$/ }).map((a) => a.textContent)
const tab = (name: RegExp) => screen.getByRole('link', { name })
const item = (bookTitle: string) => screen.getByRole('link', { name: `『${bookTitle}』` }).closest('article') as HTMLElement

describe('ProfileView（S-5）', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    observed = []
    vi.stubGlobal('IntersectionObserver', FakeObserver)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('PV-01 表示名、@ID、「フォローされています」、自己紹介（改行そのまま）、利用を始めた月、数を出す。他人には「プロフィールを編集」を出さない', async () => {
    vi.mocked(usersApi.fetchProfile).mockResolvedValue(profile())
    vi.mocked(usersApi.fetchShelf).mockResolvedValue(page([review(1)]))
    await setup()
    expect(await screen.findByRole('heading', { name: '鈴木花子' })).toBeInTheDocument()
    expect(usersApi.fetchProfile).toHaveBeenCalledWith('suzuki')
    expect(screen.getByText('@suzuki')).toBeInTheDocument()
    expect(screen.getByText('フォローされています')).toBeInTheDocument()
    expect(screen.getByText(/技術書を中心に/).textContent).toBe('技術書を中心に読んでいます。\n小説も少し。')
    // 世界標準時では11月30日だが、日本では12月1日
    expect(screen.getByText('2026年12月から利用しています')).toBeInTheDocument()
    expect(screen.getByText('フォロー中').textContent).toBe('2 フォロー中')
    expect(screen.getByText('フォロワー').textContent).toBe('10 フォロワー')
    expect(screen.getByText(/^読了 .*冊$/).textContent).toBe('読了 12冊')
    expect(screen.queryByRole('link', { name: 'プロフィールを編集' })).not.toBeInTheDocument()
  })

  it('PV-02 自分のプロフィールには「プロフィールを編集」（S-6 へ）。自己紹介がなければ出さない', async () => {
    vi.mocked(usersApi.fetchProfile).mockResolvedValue(
      profile({ id: '1', username: 'yamada', displayName: '山田', bio: null, followsMe: false }),
    )
    vi.mocked(usersApi.fetchShelf).mockResolvedValue(page([]))
    await setup('/users/yamada')
    expect(await screen.findByRole('link', { name: 'プロフィールを編集' })).toHaveAttribute('href', '/settings/profile')
    expect(screen.queryByText('フォローされています')).not.toBeInTheDocument()
    expect(screen.queryByText(/技術書/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^フォロー/ })).not.toBeInTheDocument()
  })

  it('PV-03 初めは「読書中」のタブ。タブには件数を出し、選んでいるタブに印（aria-current）を付ける', async () => {
    vi.mocked(usersApi.fetchProfile).mockResolvedValue(profile())
    vi.mocked(usersApi.fetchShelf).mockResolvedValue(page([review(2), review(1)]))
    await setup()
    await waitFor(() => expect(titles()).toEqual(['『本2』', '『本1』']))
    expect(usersApi.fetchShelf).toHaveBeenCalledWith('suzuki', 'reading', null)
    expect(tab(/^読書中 2$/)).toHaveAttribute('aria-current', 'page')
    expect(tab(/^読了 12$/)).not.toHaveAttribute('aria-current')
    expect(screen.getByRole('navigation', { name: '本棚' })).toBeInTheDocument()
  })

  it('PV-04 読書中が0件で読了が1件以上なら、初めは「読了」のタブ', async () => {
    vi.mocked(usersApi.fetchProfile).mockResolvedValue(profile({ readingCount: 0 }))
    vi.mocked(usersApi.fetchShelf).mockResolvedValue(page([]))
    await setup()
    await waitFor(() => expect(usersApi.fetchShelf).toHaveBeenCalledWith('suzuki', 'finished', null))
    expect(await screen.findByText('読了した本はありません')).toBeInTheDocument()
  })

  it('PV-05 URL で選んだタブが先（読書中が0件でも ?shelf=reading なら読書中）。タブを押すと URL に残し、そのタブを読み直す。空なら案内', async () => {
    vi.mocked(usersApi.fetchProfile).mockResolvedValue(profile({ readingCount: 0 }))
    vi.mocked(usersApi.fetchShelf)
      .mockResolvedValueOnce(page([]))
      .mockResolvedValueOnce(page([review(5, { status: 'FINISHED', finishedAt: '2026-12-05T00:00:00.000Z' })]))
    const { router, user } = await setup('/users/suzuki?shelf=reading')
    expect(await screen.findByText('読書中の本はありません')).toBeInTheDocument()
    await user.click(tab(/^読了 12$/))
    await waitFor(() => expect(titles()).toEqual(['『本5』']))
    expect(router.currentRoute.value.fullPath).toBe('/users/suzuki?shelf=finished')
    expect(usersApi.fetchShelf).toHaveBeenLastCalledWith('suzuki', 'finished', null)
    expect(tab(/^読了 12$/)).toHaveAttribute('aria-current', 'page')
    // プロフィールは読み直さない
    expect(usersApi.fetchProfile).toHaveBeenCalledTimes(1)
  })

  it('PV-06 いないユーザーは「このユーザーは見つかりません」。ほかの誤りは「読み込めませんでした」と「再読み込み」', async () => {
    vi.mocked(usersApi.fetchProfile).mockRejectedValueOnce(new ApiError({ status: 404, code: 'NOT_FOUND', detail: '見つかりません' }))
    await setup('/users/nobody')
    expect(await screen.findByText('このユーザーは見つかりません')).toBeInTheDocument()
    expect(usersApi.fetchShelf).not.toHaveBeenCalled()

    vi.mocked(usersApi.fetchProfile).mockRejectedValueOnce(networkError()).mockResolvedValueOnce(profile())
    vi.mocked(usersApi.fetchShelf).mockResolvedValue(page([review(1)]))
    document.body.innerHTML = ''
    const { user } = await setup()
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('読み込めませんでした')
    await user.click(within(alert).getByRole('button', { name: '再読み込み' }))
    await waitFor(() => expect(titles()).toEqual(['『本1』']))
  })

  it('PV-07 本棚だけ読めなかったら、一覧の代わりに「読み込めませんでした」と「再読み込み」', async () => {
    vi.mocked(usersApi.fetchProfile).mockResolvedValue(profile())
    vi.mocked(usersApi.fetchShelf).mockRejectedValueOnce(networkError()).mockResolvedValueOnce(page([review(1)]))
    const { user } = await setup()
    const alert = await screen.findByRole('alert')
    expect(screen.getByRole('heading', { name: '鈴木花子' })).toBeInTheDocument()
    await user.click(within(alert).getByRole('button', { name: '再読み込み' }))
    await waitFor(() => expect(titles()).toEqual(['『本1』']))
  })

  it('PV-08 下の端が見えたら、続きの印で次を読んで足す。終わりまで読んだら「これ以上のレビューはありません」', async () => {
    vi.mocked(usersApi.fetchProfile).mockResolvedValue(profile())
    vi.mocked(usersApi.fetchShelf).mockResolvedValueOnce(page([review(2)], 'c1')).mockResolvedValueOnce(page([review(1)]))
    await setup()
    await waitFor(() => expect(titles()).toEqual(['『本2』']))
    fire()
    await waitFor(() => expect(titles()).toEqual(['『本2』', '『本1』']))
    expect(usersApi.fetchShelf).toHaveBeenLastCalledWith('suzuki', 'reading', 'c1')
    expect(screen.getByText('これ以上のレビューはありません')).toBeInTheDocument()
  })

  it('PV-09 自分のレビューを「読了にする」と、今のタブから外し、タブの件数と読了の冊数を合わせる', async () => {
    vi.mocked(usersApi.fetchProfile).mockResolvedValue(
      profile({ id: '1', username: 'yamada', readingCount: 1, finishedCount: 3, followsMe: false }),
    )
    const mine = review(1, { user: { id: '1', username: 'yamada', displayName: '山田' } })
    vi.mocked(usersApi.fetchShelf).mockResolvedValue(page([mine]))
    vi.mocked(reviewsApi.changeStatus).mockResolvedValue({ ...mine, status: 'FINISHED', finishedAt: '2026-12-08T00:00:00.000Z' })
    const { user } = await setup('/users/yamada')
    await waitFor(() => expect(titles()).toEqual(['『本1』']))
    await user.click(screen.getByRole('button', { name: '読了にする' }))
    expect(await screen.findByText('読書中の本はありません')).toBeInTheDocument()
    expect(tab(/^読書中 0$/)).toHaveAttribute('aria-current', 'page')
    expect(tab(/^読了 4$/)).toBeInTheDocument()
    expect(screen.getByText(/^読了 .*冊$/).textContent).toBe('読了 4冊')
    expect(useToastStore().message).toBe('『本1』を読了にしました')
  })

  it('PV-10 自分のレビューを消すと、一覧から外し、そのタブの件数を減らす', async () => {
    vi.mocked(usersApi.fetchProfile).mockResolvedValue(profile({ id: '1', username: 'yamada', readingCount: 2, followsMe: false }))
    const mine = (id: number) => review(id, { user: { id: '1', username: 'yamada', displayName: '山田' } })
    vi.mocked(usersApi.fetchShelf).mockResolvedValue(page([mine(2), mine(1)]))
    vi.mocked(reviewsApi.deleteReview).mockResolvedValue(undefined)
    const { user } = await setup('/users/yamada')
    await waitFor(() => expect(titles()).toEqual(['『本2』', '『本1』']))
    await user.click(within(item('本2')).getByRole('button', { name: '削除' }))
    await user.click(
      within(screen.getByRole('dialog', { name: 'このレビューを削除しますか？ 返信と写真も消え、元に戻せません。' })).getByRole('button', {
        name: '削除する',
      }),
    )
    await waitFor(() => expect(titles()).toEqual(['『本1』']))
    expect(tab(/^読書中 1$/)).toBeInTheDocument()
  })

  it('PV-11 別の人の本棚へ移ったら読み直す。前の人の遅れた返事では書きかえない', async () => {
    let finishFirst: (p: Profile) => void = () => {}
    vi.mocked(usersApi.fetchProfile)
      .mockReturnValueOnce(new Promise((resolve) => (finishFirst = resolve)))
      .mockResolvedValueOnce(profile({ id: '3', username: 'sato', displayName: '佐藤健' }))
    vi.mocked(usersApi.fetchShelf).mockResolvedValue(page([]))
    const { router } = await setup()
    await router.push('/users/sato')
    expect(await screen.findByRole('heading', { name: '佐藤健' })).toBeInTheDocument()
    finishFirst(profile())
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(screen.getByRole('heading', { name: '佐藤健' })).toBeInTheDocument()
    expect(usersApi.fetchShelf).toHaveBeenCalledTimes(1)
    expect(usersApi.fetchShelf).toHaveBeenCalledWith('sato', 'reading', null)
  })

  it('PV-12 他人にはフォローボタン。押すとフォロワー数を合わせる。フォロー数・フォロワー数は S-7 へのリンク（#90）', async () => {
    vi.mocked(usersApi.fetchProfile).mockResolvedValue(profile())
    vi.mocked(usersApi.fetchShelf).mockResolvedValue(page([]))
    vi.mocked(usersApi.follow).mockResolvedValue({ following: true, followerCount: 11 })
    vi.mocked(usersApi.unfollow).mockResolvedValue({ following: false, followerCount: 10 })
    const { user } = await setup()
    await screen.findByRole('heading', { name: '鈴木花子' })
    expect(screen.getByRole('link', { name: '2 フォロー中' })).toHaveAttribute('href', '/users/suzuki/following')
    expect(screen.getByRole('link', { name: '10 フォロワー' })).toHaveAttribute('href', '/users/suzuki/followers')

    await user.click(screen.getByRole('button', { name: 'フォロー' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'フォロー中' })).toBeInTheDocument())
    expect(screen.getByRole('link', { name: '11 フォロワー' })).toBeInTheDocument()
    expect(usersApi.follow).toHaveBeenCalledWith('suzuki')

    await user.click(screen.getByRole('button', { name: 'フォロー中' }))
    const dialog = screen.getByRole('dialog', { name: '鈴木花子さんのフォローを解除しますか？' })
    await user.click(within(dialog).getByRole('button', { name: '解除する' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'フォロー' })).toBeInTheDocument())
    expect(screen.getByRole('link', { name: '10 フォロワー' })).toBeInTheDocument()
    expect(usersApi.unfollow).toHaveBeenCalledWith('suzuki')
  })
})
