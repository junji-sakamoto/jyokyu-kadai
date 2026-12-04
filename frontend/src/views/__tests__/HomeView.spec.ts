// S-3 タイムライン（docs/テスト設計/05_画面の部品.md TL-01〜08。docs/画面設計.md 4・7章）
import { render, screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { ApiError } from '@/api/client'
import * as reviewsApi from '@/api/reviews'
import type { Review, ReviewPage } from '@/api/reviews'
import HomeView from '../HomeView.vue'

vi.mock('@/api/reviews')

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

async function setup() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: HomeView },
      { path: '/reviews/:id', name: 'review', component: { template: '<p>詳細</p>' } },
    ],
  })
  await router.push('/')
  await router.isReady()
  render(HomeView, { global: { plugins: [router] } })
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
    vi.mocked(reviewsApi.fetchTimeline).mockResolvedValue(page(3, 3, null))
    await setup()
    expect(screen.getByText('読み込み中…')).toBeInTheDocument()
    await waitFor(() => expect(titles()).toEqual(['『本3』', '『本2』', '『本1』']))
    expect(reviewsApi.fetchTimeline).toHaveBeenCalledWith()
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
    expect(reviewsApi.fetchTimeline).toHaveBeenLastCalledWith('c1')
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
    expect(reviewsApi.fetchTimeline).toHaveBeenLastCalledWith('c1')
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
    expect(reviewsApi.fetchTimeline).toHaveBeenLastCalledWith('c2')
  })
})
