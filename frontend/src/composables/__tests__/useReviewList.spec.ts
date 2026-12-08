// 続きの印で読むレビューの一覧（docs/テスト設計/04_画面のロジック.md UL-01〜04。docs/画面設計.md 4章「続きの読み込み」）
// S-3・S-5 の画面のテスト（TL、PV）で通らない、遅れた返事と、一覧にないレビューの扱いをここで確かめる
import { render } from '@testing-library/vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import type { Review, ReviewPage } from '@/api/reviews'
import { useReviewList } from '../useReviewList'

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
const page = (ids: number[], nextCursor: string | null = null): ReviewPage => ({ items: ids.map(review), nextCursor })

/** 返事を外から決められる約束（遅れた返事を作るため） */
function deferred<T>() {
  let resolve: (value: T) => void = () => {}
  let reject: (reason: unknown) => void = () => {}
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

/** IntersectionObserver のまね。下の端が「見えた」ことにできる */
let fire: () => void = () => {}
class FakeObserver {
  constructor(callback: IntersectionObserverCallback) {
    fire = () => callback([{ isIntersecting: true } as IntersectionObserverEntry], this as never)
  }
  observe() {}
  unobserve() {}
  disconnect() {}
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

/** 部品の中で useReviewList を使い、返ってきたものを取り出す */
function mount(fetchPage: (cursor: string | null) => Promise<ReviewPage>) {
  let list!: ReturnType<typeof useReviewList>
  const Host = defineComponent({
    setup() {
      const footer = ref<HTMLElement | null>(null)
      list = useReviewList({ fetchPage, footer, section: ref(null), heading: ref(null) })
      return () => h('div', [h('div', { ref: footer })])
    },
  })
  render(Host)
  return list
}

describe('useReviewList', () => {
  beforeEach(() => {
    vi.stubGlobal('IntersectionObserver', FakeObserver)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('UL-01 読み直したら、前の読み込みの遅れた返事（読めた・読めなかった）では書きかえない', async () => {
    const first = deferred<ReviewPage>()
    const second = deferred<ReviewPage>()
    const third = deferred<ReviewPage>()
    const fetchPage = vi.fn<(cursor: string | null) => Promise<ReviewPage>>()
    fetchPage
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise)
      .mockReturnValueOnce(third.promise)
      .mockResolvedValueOnce(page([4]))
    const list = mount(fetchPage)
    void list.loadFirst()
    void list.loadFirst()
    second.resolve(page([2]))
    await flush()
    first.resolve(page([1]))
    await flush()
    expect(list.reviews.value.map((r) => r.id)).toEqual(['2'])

    // 読めなかった遅れた返事でも、「読み込めませんでした」にしない
    void list.loadFirst()
    await list.loadFirst()
    third.reject(new Error('前の読み込み'))
    await flush()
    expect(list.state.value).toBe('ready')
    expect(list.reviews.value.map((r) => r.id)).toEqual(['4'])
  })

  it('UL-02 続きを読んでいるあいだに読み直したら、続きの遅れた返事（読めた・読めなかった）では書きかえない', async () => {
    const more = deferred<ReviewPage>()
    const moreAgain = deferred<ReviewPage>()
    const fetchPage = vi.fn<(cursor: string | null) => Promise<ReviewPage>>()
    fetchPage
      .mockResolvedValueOnce(page([3], 'c1'))
      .mockReturnValueOnce(more.promise)
      .mockResolvedValueOnce(page([9], 'c2'))
      .mockReturnValueOnce(moreAgain.promise)
      .mockResolvedValueOnce(page([8]))
    const list = mount(fetchPage)
    await list.loadFirst()
    fire()
    await list.loadFirst()
    more.resolve(page([2, 1]))
    await flush()
    expect(list.reviews.value.map((r) => r.id)).toEqual(['9'])
    expect(list.nextCursor.value).toBe('c2')

    fire()
    await list.loadFirst()
    moreAgain.reject(new Error('前の続き'))
    await flush()
    expect(list.moreState.value).toBe('idle')
    expect(list.reviews.value.map((r) => r.id)).toEqual(['8'])
  })

  it('UL-03 読み込み中と、続きがないときは、下の端が見えても続きを読まない', async () => {
    const fetchPage = vi.fn<(cursor: string | null) => Promise<ReviewPage>>().mockResolvedValue(page([1]))
    const list = mount(fetchPage)
    fire()
    expect(fetchPage).not.toHaveBeenCalled()
    await list.loadFirst()
    fire()
    expect(fetchPage).toHaveBeenCalledTimes(1)
  })

  it('UL-04 一覧にないレビューを書きかえる・外すように頼まれても、何もしない', async () => {
    const list = mount(vi.fn<(cursor: string | null) => Promise<ReviewPage>>().mockResolvedValue(page([1])))
    await list.loadFirst()
    list.replace({ ...review(5), bookTitle: '別の本' })
    list.remove(review(5))
    expect(list.reviews.value.map((r) => r.bookTitle)).toEqual(['本1'])
    list.prepend(review(2))
    expect(list.reviews.value.map((r) => r.id)).toEqual(['2', '1'])
  })
})
