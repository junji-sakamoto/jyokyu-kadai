// レビューの表示（docs/テスト設計/05_画面の部品.md RI-01〜15。docs/画面設計.md 7章）
import { fireEvent, render, screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { ApiError } from '@/api/client'
import * as helpfulsApi from '@/api/helpfuls'
import type { Review } from '@/api/reviews'
import { useAuthStore } from '@/stores/auth'
import ReviewItem from '../ReviewItem.vue'

vi.mock('@/api/helpfuls')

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

/** me：ログインしている人の id（なしならログインしていない人として描く） */
async function setup(props: { review: Review; detail?: boolean; busy?: boolean }, me: string | null = null) {
  const pinia = createPinia()
  setActivePinia(pinia)
  if (me) useAuthStore().user = { id: me, username: 'me', displayName: '私', email: 'me@example.com' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: { template: '<p>タイムライン</p>' } },
      { path: '/reviews/:id', name: 'review', component: { template: '<p>詳細</p>' } },
      { path: '/users/:username', name: 'profile', component: { template: '<p>プロフィール</p>' } },
    ],
  })
  await router.push('/')
  await router.isReady()
  return render(ReviewItem, { props, global: { plugins: [pinia, router] } })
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

  it('RI-10 自分のレビューにだけ「読了にする」「編集」「削除」（赤い文字）を出す。ほかの人のレビューには出さない', async () => {
    await setup({ review: review() }, '1')
    expect(screen.getByRole('button', { name: '読了にする' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '編集' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '削除' })).toHaveClass('text-danger')
    await setup({ review: review({ id: '8', user: { id: '2', username: 'sato', displayName: '佐藤' } }) }, '1')
    expect(screen.getAllByRole('button', { name: '編集' })).toHaveLength(1)
  })

  it('RI-11 読了のレビューは「読書中に戻す」。押したことを親に知らせ、送っているあいだは押せない', async () => {
    const target = review({ status: 'FINISHED', finishedAt: '2026-12-01T05:00:00.000Z' })
    const { emitted } = await setup({ review: target }, '1')
    const u = userEvent.setup()
    await u.click(screen.getByRole('button', { name: '読書中に戻す' }))
    await u.click(screen.getByRole('button', { name: '編集' }))
    await u.click(screen.getByRole('button', { name: '削除' }))
    expect(emitted()['toggle-status']).toEqual([[target]])
    expect(emitted().edit).toEqual([[target]])
    expect(emitted().remove).toEqual([[target]])

    await setup({ review: review({ id: '8' }), busy: true }, '1')
    expect(screen.getByRole('button', { name: '読了にする' })).toBeDisabled()
  })

  it('RI-12 自分のレビューの「参考になった」は数だけ。ほかの人のレビューはボタンにし、結果と「消されていた」を親に知らせる（#61）', async () => {
    await setup({ review: review() }, '1')
    expect(screen.queryByRole('button', { name: /参考になった/ })).not.toBeInTheDocument()
    expect(screen.getByTitle('自分のレビューには付けられません')).toHaveTextContent('参考になった 3')

    const others = review({ id: '8', user: { id: '2', username: 'sato', displayName: '佐藤' } })
    vi.mocked(helpfulsApi.markHelpful).mockResolvedValueOnce({ helpfulCount: 4, helpfulByMe: true })
    vi.mocked(helpfulsApi.unmarkHelpful).mockRejectedValueOnce(new ApiError({ status: 404, code: 'NOT_FOUND', detail: 'なし' }))
    const { emitted, rerender } = await setup({ review: others }, '1')
    const u = userEvent.setup()
    await u.click(screen.getByRole('button', { name: '参考になった 3件' }))
    await waitFor(() => expect(emitted()['helpful-change']).toEqual([[others, { helpfulCount: 4, helpfulByMe: true }]]))

    await rerender({ review: { ...others, helpfulCount: 4, helpfulByMe: true } })
    await u.click(screen.getByRole('button', { name: '参考になった 4件' }))
    await waitFor(() => expect(emitted().gone).toHaveLength(1))
  })
  it('RI-13 写真があれば「『書籍名』の写真」を出す。一覧は小さく後から読み込み、詳細は大きく出す。なければ出さない（#73）', async () => {
    const withPhoto = review({ photoUrl: 'https://s3.example/a.jpg' })
    const { container, unmount } = await setup({ review: withPhoto })
    const img = screen.getByRole('img', { name: '『星の王子さま』の写真' })
    expect(img).toHaveAttribute('loading', 'lazy')
    expect(container.querySelector('.review-head-detail')).toBeNull()
    unmount()

    const detail = await setup({ review: withPhoto, detail: true })
    expect(detail.container.querySelector('.review-head-detail .review-photo-detail')).not.toBeNull()
    detail.unmount()

    await setup({ review: review() })
    expect(screen.queryByRole('img', { name: /の写真$/ })).not.toBeInTheDocument()
  })

  it('RI-14 写真を読み込めなければ、代わりに「写真を読み込めませんでした」を出し、ほかの表示は残す（#73）', async () => {
    await setup({ review: review({ photoUrl: 'https://s3.example/expired.jpg' }) })
    await fireEvent.error(screen.getByRole('img', { name: '『星の王子さま』の写真' }))
    expect(screen.getByText('写真を読み込めませんでした')).toBeInTheDocument()
    expect(screen.getByText('大人になってから読むと、まったく違う本に見えた。')).toBeInTheDocument()
  })
  it('RI-15 書いた人の表示名と @ID は、その人の S-5 へのリンク（F-67。#88）', async () => {
    await setup({ review: review() })
    const link = screen.getByRole('link', { name: /^山田太郎\s*@yamada_taro$/ })
    expect(link).toHaveAttribute('href', '/users/yamada_taro')
  })

  it('RI-16 表示名と書籍名のリンクには、押すと何が起きるかの吹き出しを付ける。自分のレビューなら「自分のページ」（#122）', async () => {
    const { unmount } = await setup({ review: review() })
    expect(screen.getByRole('link', { name: /^山田太郎\s*@yamada_taro$/ })).toHaveAccessibleDescription(
      '山田太郎さんのページを開きます（フォローはここから）',
    )
    expect(screen.getByRole('link', { name: '『星の王子さま』' })).toHaveAccessibleDescription(
      'レビューの詳細を開きます（返信はここから）',
    )
    unmount()

    await setup({ review: review() }, '1')
    expect(screen.getByRole('link', { name: /^山田太郎\s*@yamada_taro$/ })).toHaveAccessibleDescription('自分のページを開きます')
  })

  it('RI-17 詳細の形では、書籍名は見出しなので吹き出しを付けない（#122）', async () => {
    await setup({ review: review(), detail: true })
    expect(screen.getAllByRole('tooltip', { hidden: true })).toHaveLength(1)
  })

})
