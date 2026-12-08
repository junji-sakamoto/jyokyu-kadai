// S-3 タイムライン（docs/テスト設計/05_画面の部品.md TL-01〜17。docs/画面設計.md 4・7・12章）
import { render, screen, waitFor, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import { ApiError } from '@/api/client'
import * as helpfulsApi from '@/api/helpfuls'
import * as reviewsApi from '@/api/reviews'
import type { Review, ReviewPage } from '@/api/reviews'
import * as usersApi from '@/api/users'
import type { Profile } from '@/api/users'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import HomeView from '../HomeView.vue'

vi.mock('@/api/reviews')
vi.mock('@/api/helpfuls')
vi.mock('@/api/users')

const review = (id: number): Review => ({
  id: String(id),
  user: { id: '1', username: 'yamada', displayName: '山田' },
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
})
const page = (from: number, count: number, nextCursor: string | null): ReviewPage => ({
  items: Array.from({ length: count }, (_, i) => review(from - i)),
  nextCursor,
})
const networkError = () => new ApiError({ status: 0, code: 'NETWORK', detail: 'つながりません' })

/** IntersectionObserver のまね。見張っている部品が「見えた」ことにできる */
let observed: Element[] = []
let fire: (visible: boolean) => void = () => {}
class FakeObserver {
  constructor(callback: IntersectionObserverCallback) {
    fire = (visible) => {
      callback(observed.map((target) => ({ isIntersecting: visible, target }) as IntersectionObserverEntry), this as never)
    }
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

/** 自分のプロフィール（「フォロー中」のタブで、フォローしている人数を見る） */
const me = (followingCount: number): Profile => ({
  id: '1',
  username: 'yamada',
  displayName: '山田',
  bio: null,
  createdAt: '2026-12-01T00:00:00.000Z',
  followingCount,
  followerCount: 0,
  readingCount: 0,
  finishedCount: 0,
  followedByMe: false,
  followsMe: false,
})

let router: Router

async function setup(path = '/') {
  const pinia = createPinia()
  setActivePinia(pinia)
  // 一覧のレビューは、すべてログインしている人（id 1）が書いたもの
  useAuthStore().user = { id: '1', username: 'yamada', displayName: '山田', email: 'yamada@example.com' }
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: HomeView },
      { path: '/reviews/:id', name: 'review', component: { template: '<p>詳細</p>' } },
      { path: '/users/:username', name: 'profile', component: { template: '<p>プロフィール</p>' } },
    ],
  })
  await router.push(path)
  await router.isReady()
  render(HomeView, { global: { plugins: [pinia, router] } })
  render(ConfirmDialog, { global: { plugins: [pinia] } })
  return userEvent.setup()
}

const titles = () => screen.getAllByRole('link', { name: /^『本\d+』$/ }).map((a) => a.textContent)

describe('HomeView（タイムライン）', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    observed = []
    vi.stubGlobal('IntersectionObserver', FakeObserver)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('TL-01 読み込み中は「読み込み中…」。読めたら新しい順に出す', async () => {
    let respond: (value: ReviewPage) => void = () => {}
    vi.mocked(reviewsApi.fetchTimeline).mockReturnValue(new Promise((resolve) => (respond = resolve)))
    await setup()
    expect(screen.getByText('読み込み中…')).toBeInTheDocument()
    respond(page(3, 3, null))
    await waitFor(() => expect(titles()).toEqual(['『本3』', '『本2』', '『本1』']))
    // 初めは続きの印なし（null）で読む
    expect(reviewsApi.fetchTimeline).toHaveBeenCalledWith(null, 'all')
  })

  it('TL-02 続きがなければ「これ以上のレビューはありません」', async () => {
    vi.mocked(reviewsApi.fetchTimeline).mockResolvedValue(page(1, 1, null))
    await setup()
    expect(await screen.findByText('これ以上のレビューはありません')).toBeInTheDocument()
  })

  it('TL-03 下の端が見えたら、続きの印を送って次の20件を足す', async () => {
    vi.mocked(reviewsApi.fetchTimeline).mockResolvedValueOnce(page(40, 20, 'c1')).mockResolvedValueOnce(page(20, 20, null))
    await setup()
    await waitFor(() => expect(titles()).toHaveLength(20))
    expect(screen.queryByText('これ以上のレビューはありません')).not.toBeInTheDocument()
    fire(true)
    await waitFor(() => expect(titles()).toHaveLength(40))
    expect(reviewsApi.fetchTimeline).toHaveBeenLastCalledWith('c1', 'all')
    expect(new Set(titles()).size).toBe(40)
    expect(screen.getByText('これ以上のレビューはありません')).toBeInTheDocument()
  })

  it('TL-04 下の端が見えていなければ読まない。読んでいるあいだに何度見えても、1回しか頼まない', async () => {
    let resolveMore: (p: ReviewPage) => void = () => {}
    vi.mocked(reviewsApi.fetchTimeline)
      .mockResolvedValueOnce(page(40, 20, 'c1'))
      .mockReturnValueOnce(new Promise((r) => (resolveMore = r)))
    await setup()
    await waitFor(() => expect(titles()).toHaveLength(20))
    fire(false)
    expect(reviewsApi.fetchTimeline).toHaveBeenCalledTimes(1)
    fire(true)
    fire(true)
    expect(await screen.findByText('読み込み中…')).toBeInTheDocument()
    expect(reviewsApi.fetchTimeline).toHaveBeenCalledTimes(2)
    resolveMore(page(20, 20, null))
    await waitFor(() => expect(titles()).toHaveLength(40))
  })

  it('TL-05 続きを読めなかったら「読み込めませんでした」。「再読み込み」で読み直せる', async () => {
    vi.mocked(reviewsApi.fetchTimeline)
      .mockResolvedValueOnce(page(40, 20, 'c1'))
      .mockRejectedValueOnce(networkError())
      .mockResolvedValueOnce(page(20, 20, null))
    const user = await setup()
    await waitFor(() => expect(titles()).toHaveLength(20))
    fire(true)
    expect(await screen.findByText('読み込めませんでした')).toBeInTheDocument()
    // 読めなかったあとは、見えても自動では読み直さない
    fire(true)
    expect(reviewsApi.fetchTimeline).toHaveBeenCalledTimes(2)
    await user.click(screen.getByRole('button', { name: '再読み込み' }))
    await waitFor(() => expect(titles()).toHaveLength(40))
    expect(reviewsApi.fetchTimeline).toHaveBeenLastCalledWith('c1', 'all')
  })

  it('TL-06 初めに読めなかったら「タイムラインを読み込めませんでした」。「再読み込み」で読み直せる', async () => {
    vi.mocked(reviewsApi.fetchTimeline).mockRejectedValueOnce(networkError()).mockResolvedValueOnce(page(1, 1, null))
    const user = await setup()
    expect(await screen.findByRole('alert')).toHaveTextContent('タイムラインを読み込めませんでした')
    await user.click(screen.getByRole('button', { name: '再読み込み' }))
    await waitFor(() => expect(titles()).toEqual(['『本1』']))
  })

  it('TL-07 1件もなければ案内を出す（「これ以上…」は出さない）', async () => {
    vi.mocked(reviewsApi.fetchTimeline).mockResolvedValue(page(0, 0, null))
    await setup()
    expect(await screen.findByText('まだレビューはありません。最初のレビューを書いてみましょう')).toBeInTheDocument()
    expect(screen.queryByText('これ以上のレビューはありません')).not.toBeInTheDocument()
  })

  it('TL-08 読み終えても下の端が見えていれば、見張り直して続けて読む', async () => {
    vi.mocked(reviewsApi.fetchTimeline)
      .mockResolvedValueOnce(page(60, 20, 'c1'))
      .mockResolvedValueOnce(page(40, 20, 'c2'))
      .mockResolvedValueOnce(page(20, 20, null))
    await setup()
    await waitFor(() => expect(titles()).toHaveLength(20))
    const observe = vi.spyOn(FakeObserver.prototype, 'observe')
    fire(true)
    await waitFor(() => expect(titles()).toHaveLength(40))
    // 読み終えたら、下の端を見張り直す（本物のブラウザは、見えていればすぐに知らせる）
    expect(observe).toHaveBeenCalled()
    fire(true)
    await waitFor(() => expect(titles()).toHaveLength(60))
    expect(reviewsApi.fetchTimeline).toHaveBeenLastCalledWith('c2', 'all')
  })

  /** 一覧の中の、書籍名のレビュー */
  const item = (bookTitle: string) => screen.getByRole('link', { name: `『${bookTitle}』` }).closest('article') as HTMLElement
  const confirmDialog = () => screen.getByRole('dialog', { name: 'このレビューを削除しますか？ 返信と写真も消え、元に戻せません。' })

  it('TL-09 「レビューを書く」で S-9（作る形）を開き、投稿したら一番上に足す。スマートフォン向けの ✏ も同じ名前', async () => {
    vi.mocked(reviewsApi.fetchTimeline).mockResolvedValue(page(2, 2, null))
    vi.mocked(reviewsApi.createReview).mockResolvedValue({ ...review(3), bookTitle: '新しい本' })
    const user = await setup()
    await waitFor(() => expect(titles()).toHaveLength(2))
    const buttons = screen.getAllByRole('button', { name: 'レビューを書く' })
    expect(buttons).toHaveLength(2)
    await user.click(buttons[0] as HTMLElement)
    expect(screen.getByRole('heading', { name: 'レビューを書く', level: 2 })).toBeInTheDocument()
    await user.type(screen.getByRole('textbox', { name: '書籍名' }), '新しい本')
    await user.click(screen.getByRole('radio', { name: '星5つ' }))
    await user.type(screen.getByRole('textbox', { name: '感想' }), 'よかった')
    await user.click(screen.getByRole('button', { name: '投稿する' }))
    await waitFor(() => expect(screen.getAllByRole('link', { name: /^『.+』$/ }).map((a) => a.textContent)).toEqual(['『新しい本』', '『本2』', '『本1』']))
    expect(screen.queryByRole('heading', { name: 'レビューを書く', level: 2 })).not.toBeInTheDocument()
  })

  it('TL-10 1件もないときも書ける。投稿したら案内を消して出す', async () => {
    vi.mocked(reviewsApi.fetchTimeline).mockResolvedValue(page(0, 0, null))
    vi.mocked(reviewsApi.createReview).mockResolvedValue(review(1))
    const user = await setup()
    await screen.findByText('まだレビューはありません。最初のレビューを書いてみましょう')
    await user.click(screen.getAllByRole('button', { name: 'レビューを書く' })[1] as HTMLElement)
    await user.type(screen.getByRole('textbox', { name: '書籍名' }), '本1')
    await user.click(screen.getByRole('radio', { name: '星3つ' }))
    await user.type(screen.getByRole('textbox', { name: '感想' }), '感想')
    await user.click(screen.getByRole('button', { name: '投稿する' }))
    await waitFor(() => expect(titles()).toEqual(['『本1』']))
    expect(screen.queryByText('まだレビューはありません。最初のレビューを書いてみましょう')).not.toBeInTheDocument()
  })

  it('TL-11 「編集」で今の値を入れて開き、保存したらその場で書きかえる（並び順は変えない）', async () => {
    vi.mocked(reviewsApi.fetchTimeline).mockResolvedValue(page(3, 3, null))
    vi.mocked(reviewsApi.updateReview).mockResolvedValue({ ...review(2), bookTitle: '直した本', editedAt: '2026-12-04T01:00:00.000Z' })
    const user = await setup()
    await waitFor(() => expect(titles()).toHaveLength(3))
    await user.click(within(item('本2')).getByRole('button', { name: '編集' }))
    const bookTitle = screen.getByRole('textbox', { name: '書籍名' })
    expect(bookTitle).toHaveValue('本2')
    await user.clear(bookTitle)
    await user.type(bookTitle, '直した本')
    await user.click(screen.getByRole('button', { name: '保存' }))
    expect(reviewsApi.updateReview).toHaveBeenCalledWith('2', expect.objectContaining({ bookTitle: '直した本' }))
    await waitFor(() =>
      expect(screen.getAllByRole('link', { name: /^『.+』$/ }).map((a) => a.textContent)).toEqual(['『本3』', '『直した本』', '『本1』']),
    )
    expect(within(item('直した本')).getByText('編集済み')).toBeInTheDocument()
  })

  it('TL-12 「読了にする」は確かめずにすぐ送り、札を変えて知らせる。失敗したら札は元のまま', async () => {
    vi.mocked(reviewsApi.fetchTimeline).mockResolvedValue(page(1, 1, null))
    vi.mocked(reviewsApi.changeStatus)
      .mockResolvedValueOnce({ ...review(1), status: 'FINISHED', finishedAt: '2026-12-04T00:00:00.000Z' })
      .mockRejectedValueOnce(new ApiError({ status: 0, code: 'NETWORK', detail: 'つながりません' }))
    const user = await setup()
    await waitFor(() => expect(titles()).toHaveLength(1))
    await user.click(screen.getByRole('button', { name: '読了にする' }))
    expect(reviewsApi.changeStatus).toHaveBeenCalledWith('1', 'FINISHED')
    expect(await screen.findByText(/^読了 /)).toBeInTheDocument()
    expect(useToastStore().message).toBe('『本1』を読了にしました')

    await user.click(screen.getByRole('button', { name: '読書中に戻す' }))
    expect(reviewsApi.changeStatus).toHaveBeenLastCalledWith('1', 'READING')
    await waitFor(() => expect(useToastStore().message).toBe('ステータスを変えられませんでした。もう一度お試しください'))
    expect(useToastStore().isError).toBe(true)
    expect(screen.getByText(/^読了 /)).toBeInTheDocument()
  })

  it('TL-13 「削除」は S-8 で確かめる。キャンセルなら消さず、「削除する」で一覧から外す。失敗したら知らせる', async () => {
    vi.mocked(reviewsApi.fetchTimeline).mockResolvedValue(page(2, 2, null))
    vi.mocked(reviewsApi.deleteReview)
      .mockRejectedValueOnce(new ApiError({ status: 0, code: 'NETWORK', detail: 'つながりません' }))
      .mockResolvedValueOnce(undefined)
    const user = await setup()
    await waitFor(() => expect(titles()).toHaveLength(2))

    await user.click(within(item('本2')).getByRole('button', { name: '削除' }))
    await user.click(within(confirmDialog()).getByRole('button', { name: 'キャンセル' }))
    expect(reviewsApi.deleteReview).not.toHaveBeenCalled()

    await user.click(within(item('本2')).getByRole('button', { name: '削除' }))
    await user.click(within(confirmDialog()).getByRole('button', { name: '削除する' }))
    await waitFor(() => expect(useToastStore().message).toBe('削除できませんでした。もう一度お試しください'))
    expect(titles()).toEqual(['『本2』', '『本1』'])

    await user.click(within(item('本2')).getByRole('button', { name: '削除' }))
    await user.click(within(confirmDialog()).getByRole('button', { name: '削除する' }))
    await waitFor(() => expect(titles()).toEqual(['『本1』']))
    expect(reviewsApi.deleteReview).toHaveBeenLastCalledWith('2')
    expect(useToastStore().message).toBe('レビューを削除しました')
  })

  it('TL-14 消したら、次のレビューの書籍名へフォーカスを移す。最後なら1つ前、1件もなくなったら見出しへ（#51）', async () => {
    vi.mocked(reviewsApi.fetchTimeline).mockResolvedValue(page(3, 3, null))
    vi.mocked(reviewsApi.deleteReview).mockResolvedValue(undefined)
    const user = await setup()
    await waitFor(() => expect(titles()).toHaveLength(3))
    const remove = async (bookTitle: string) => {
      await user.click(within(item(bookTitle)).getByRole('button', { name: '削除' }))
      await user.click(within(confirmDialog()).getByRole('button', { name: '削除する' }))
    }

    await remove('本2')
    await waitFor(() => expect(screen.getByRole('link', { name: '『本1』' })).toHaveFocus())
    await remove('本1')
    await waitFor(() => expect(screen.getByRole('link', { name: '『本3』' })).toHaveFocus())
    await remove('本3')
    await waitFor(() => expect(screen.getByRole('heading', { name: 'タイムライン', level: 1 })).toHaveFocus())
  })

  it('TL-15 ほかの人のレビューに参考になったを付けると、その1件の数だけ変わる。消されていたら一覧から外す（#61）', async () => {
    const others = (id: number): Review => ({ ...review(id), user: { id: '2', username: 'sato', displayName: '佐藤' } })
    vi.mocked(reviewsApi.fetchTimeline).mockResolvedValue({ items: [others(3), others(2), others(1)], nextCursor: null })
    vi.mocked(helpfulsApi.markHelpful)
      .mockResolvedValueOnce({ helpfulCount: 2, helpfulByMe: true })
      .mockRejectedValueOnce(new ApiError({ status: 404, code: 'NOT_FOUND', detail: '見つかりません' }))
    const user = await setup()
    await waitFor(() => expect(titles()).toHaveLength(3))

    await user.click(within(item('本2')).getByRole('button', { name: '参考になった 0件' }))
    await waitFor(() => expect(within(item('本2')).getByRole('button', { name: '参考になった 2件' })).toBeInTheDocument())
    expect(within(item('本3')).getByRole('button', { name: '参考になった 0件' })).toBeInTheDocument()
    expect(titles()).toEqual(['『本3』', '『本2』', '『本1』'])

    await user.click(within(item('本1')).getByRole('button', { name: '参考になった 0件' }))
    await waitFor(() => expect(titles()).toEqual(['『本3』', '『本2』']))
    expect(useToastStore().message).toBe('このレビューは削除されました')
  })

  it('TL-16 「全体」「フォロー中」のタブ。初めは「全体」。押すと URL に残し（/?tab=following）、そのタブで読み直す（F-30。#90）', async () => {
    vi.mocked(reviewsApi.fetchTimeline).mockResolvedValue(page(1, 1, null))
    vi.mocked(usersApi.fetchProfile).mockResolvedValue(me(2))
    const user = await setup()
    const tabs = screen.getByRole('navigation', { name: 'タイムライン' })
    expect(within(tabs).getByRole('link', { name: '全体' })).toHaveAttribute('aria-current', 'page')
    expect(within(tabs).getByRole('link', { name: 'フォロー中' })).not.toHaveAttribute('aria-current')
    await waitFor(() => expect(reviewsApi.fetchTimeline).toHaveBeenCalledWith(null, 'all'))

    await user.click(within(tabs).getByRole('link', { name: 'フォロー中' }))
    await waitFor(() => expect(reviewsApi.fetchTimeline).toHaveBeenLastCalledWith(null, 'following'))
    expect(router.currentRoute.value.fullPath).toBe('/?tab=following')
    expect(within(tabs).getByRole('link', { name: 'フォロー中' })).toHaveAttribute('aria-current', 'page')

    await user.click(within(tabs).getByRole('link', { name: '全体' }))
    await waitFor(() => expect(reviewsApi.fetchTimeline).toHaveBeenLastCalledWith(null, 'all'))
    expect(router.currentRoute.value.fullPath).toBe('/')
  })

  it('TL-17 「フォロー中」で誰もフォローしていなければ、自分のレビューの上に案内を出す。フォローしていれば、自分のプロフィールを読めなければ出さない（#90）', async () => {
    const hint = '読書仲間をフォローすると、ここにレビューが表示されます'
    vi.mocked(reviewsApi.fetchTimeline).mockResolvedValue(page(1, 1, null))
    vi.mocked(usersApi.fetchProfile).mockResolvedValueOnce(me(0))
    await setup('/?tab=following')
    expect(await screen.findByText(hint)).toBeInTheDocument()
    expect(usersApi.fetchProfile).toHaveBeenCalledWith('yamada')
    expect(titles()).toEqual(['『本1』'])
    document.body.innerHTML = ''

    // 1件もなければ、案内と「まだレビューはありません」
    vi.mocked(reviewsApi.fetchTimeline).mockResolvedValue(page(0, 0, null))
    vi.mocked(usersApi.fetchProfile).mockResolvedValueOnce(me(0))
    await setup('/?tab=following')
    expect(await screen.findByText(hint)).toBeInTheDocument()
    expect(screen.getByText('まだレビューはありません')).toBeInTheDocument()
    document.body.innerHTML = ''

    vi.mocked(usersApi.fetchProfile).mockResolvedValueOnce(me(3))
    await setup('/?tab=following')
    await screen.findByText('まだレビューはありません')
    await waitFor(() => expect(usersApi.fetchProfile).toHaveBeenCalledTimes(3))
    expect(screen.queryByText(hint)).not.toBeInTheDocument()
    document.body.innerHTML = ''

    vi.mocked(usersApi.fetchProfile).mockRejectedValueOnce(networkError())
    await setup('/?tab=following')
    await screen.findByText('まだレビューはありません')
    await waitFor(() => expect(usersApi.fetchProfile).toHaveBeenCalledTimes(4))
    expect(screen.queryByText(hint)).not.toBeInTheDocument()
  })
})
