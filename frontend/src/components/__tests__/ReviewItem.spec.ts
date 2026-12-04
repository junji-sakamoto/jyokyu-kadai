// レビューの表示（docs/テスト設計/05_画面の部品.md RI-01〜09。docs/画面設計.md 7章）
import { render, screen } from '@testing-library/vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { Review } from '@/api/reviews'
import ReviewItem from '../ReviewItem.vue'

const NOW = new Date('2026-12-04T03:00:00.000Z')

const review = (over: Partial<Review> = {}): Review => ({
  id: '7',
  user: { id: '1', username: 'yamada_taro', displayName: '山田太郎' },
  bookTitle: '星の王子さま',
  author: 'サン＝テグジュペリ',
  rating: 4,
  status: 'READING',
  body: '大人になってから読むと、まったく違う本に見えた。',
  photoUrl: null,
  helpfulCount: 3,
  helpfulByMe: false,
  replyCount: 2,
  finishedAt: null,
  createdAt: '2026-12-04T02:57:00.000Z',
  editedAt: null,
  ...over,
})

async function setup(props: { review: Review; detail?: boolean }) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: { template: '<p>タイムライン</p>' } },
      { path: '/reviews/:id', name: 'review', component: { template: '<p>詳細</p>' } },
    ],
  })
  await router.push('/')
  await router.isReady()
  return render(ReviewItem, { props, global: { plugins: [router] } })
}

describe('ReviewItem', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('RI-01 書いた人の表示名と @ID、「3分前」、書籍名、著者、星、札を出す', async () => {
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
    await setup({ review: review() })
    expect(screen.getByText('山田太郎')).toBeInTheDocument()
    expect(screen.getByText('@yamada_taro')).toBeInTheDocument()
    expect(screen.getByText('3分前')).toHaveAttribute('title', '2026年12月4日 11:57')
    expect(screen.getByRole('link', { name: '『星の王子さま』' })).toHaveAttribute('href', '/reviews/7')
    expect(screen.getByText('サン＝テグジュペリ')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: '星4つ（5段階）' })).toHaveTextContent('★★★★☆')
    expect(screen.getByText('星4つ')).toBeInTheDocument()
    expect(screen.getByText('読書中')).toBeInTheDocument()
  })

  it('RI-02 読了なら、札に読了した日を出す', async () => {
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
    await setup({ review: review({ status: 'FINISHED', finishedAt: '2026-12-01T05:00:00.000Z' }) })
    expect(screen.getByText('読了 12月1日')).toBeInTheDocument()
  })

  it('RI-03 著者がなければ出さない。修正していなければ「編集済み」を出さない', async () => {
    await setup({ review: review({ author: null }) })
    expect(screen.queryByText('サン＝テグジュペリ')).not.toBeInTheDocument()
    expect(screen.queryByText('編集済み')).not.toBeInTheDocument()
  })

  it('RI-04 修正したレビューは「編集済み」を出し、重ねると最後に修正した日時', async () => {
    await setup({ review: review({ editedAt: '2026-12-04T01:05:00.000Z' }) })
    expect(screen.getByText('編集済み')).toHaveAttribute('title', '最後に修正：2026年12月4日 10:05')
  })

  it('RI-05 参考になった数と返信数は、0件でも出す。返信は押すと詳細へ', async () => {
    await setup({ review: review({ helpfulCount: 0, replyCount: 0 }) })
    expect(screen.getByText(/参考になった 0/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '返信 0件' })).toHaveAttribute('href', '/reviews/7')
  })

  it('RI-06 `<script>` も文字のまま出し、実行しない', async () => {
    const text = '<script>alert(1)</script>'
    const { container } = await setup({ review: review({ bookTitle: text, body: text }) })
    expect(screen.getByText(text)).toBeInTheDocument()
    expect(container.querySelector('script')).toBeNull()
  })

  it('RI-07 感想が5行に収まれば「続きを読む」を出さない。はみ出せば出す', async () => {
    await setup({ review: review() })
    expect(screen.queryByText('…… 続きを読む')).not.toBeInTheDocument()
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(200)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(120)
    await setup({ review: review({ id: '8' }) })
    expect(screen.getByRole('link', { name: '…… 続きを読む' })).toHaveAttribute('href', '/reviews/8')
  })

  it('RI-08 詳細の形では、書籍名は見出し、日時は正確な形、読了の日は年月日、感想は全文', async () => {
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(200)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(120)
    await setup({
      review: review({ status: 'FINISHED', finishedAt: '2026-12-01T05:00:00.000Z', createdAt: '2026-12-03T05:05:00.000Z' }),
      detail: true,
    })
    expect(screen.getByRole('heading', { level: 1, name: '『星の王子さま』' })).toBeInTheDocument()
    expect(screen.getByText('2026年12月3日 14:05')).toBeInTheDocument()
    expect(screen.getByText('読了 2026年12月1日')).toBeInTheDocument()
    expect(screen.queryByText('…… 続きを読む')).not.toBeInTheDocument()
    expect(screen.getByText(review().body)).not.toHaveClass('clamp')
  })

  it('RI-09 星の数は評価のとおり（1つと5つ）', async () => {
    await setup({ review: review({ rating: 1 }) })
    expect(screen.getByRole('img', { name: '星1つ（5段階）' })).toHaveTextContent('★☆☆☆☆')
    await setup({ review: review({ id: '9', rating: 5 }) })
    expect(screen.getByRole('img', { name: '星5つ（5段階）' })).toHaveTextContent('★★★★★')
  })
})
