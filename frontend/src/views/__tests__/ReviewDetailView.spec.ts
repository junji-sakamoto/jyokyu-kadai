// S-4 レビュー詳細と「← 戻る」（docs/テスト設計/05_画面の部品.md RD-01〜10。docs/画面設計.md 4・7・8章）
import { render, screen, waitFor, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { ApiError } from '@/api/client'
import * as helpfulsApi from '@/api/helpfuls'
import * as repliesApi from '@/api/replies'
import * as reviewsApi from '@/api/reviews'
import type { Review } from '@/api/reviews'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import ReviewDetailView from '../ReviewDetailView.vue'

vi.mock('@/api/reviews')
vi.mock('@/api/helpfuls')
vi.mock('@/api/replies')

const review = (over: Partial<Review> = {}): Review => ({
  id: '7',
  user: { id: '1', username: 'yamada', displayName: '山田' },
  bookTitle: '星の王子さま',
  author: null,
  rating: 4,
  status: 'READING',
  body: '1行目\n2行目\n3行目\n4行目\n5行目\n6行目',
  photoUrl: null,
  helpfulCount: 0,
  helpfulByMe: false,
  replyCount: 0,
  finishedAt: null,
  createdAt: '2026-12-03T05:05:00.000Z',
  editedAt: null,
  ...over,
})

async function setup(start: string[]) {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().user = { id: '1', username: 'yamada', displayName: '山田', email: 'yamada@example.com' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: { template: '<p>タイムライン</p>' } },
      { path: '/other', component: { template: '<p>ほかの画面</p>' } },
      { path: '/reviews/:id', name: 'review', component: ReviewDetailView, props: true },
      { path: '/users/:username', name: 'profile', component: { template: '<p>プロフィール</p>' } },
    ],
  })
  for (const path of start) await router.push(path)
  await router.isReady()
  render({ template: '<RouterView />' }, { global: { plugins: [pinia, router] } })
  render(ConfirmDialog, { global: { plugins: [pinia] } })
  return { router, user: userEvent.setup() }
}

describe('ReviewDetailView（レビュー詳細）', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(repliesApi.fetchReplies).mockResolvedValue({ items: [], nextCursor: null })
  })

  it('RD-01 URL の ID でレビューを読み、全文と正確な日時を出す', async () => {
    vi.mocked(reviewsApi.fetchReview).mockResolvedValue(review())
    await setup(['/reviews/7'])
    expect(await screen.findByRole('heading', { level: 1, name: '『星の王子さま』' })).toBeInTheDocument()
    expect(reviewsApi.fetchReview).toHaveBeenCalledWith('7')
    expect(screen.getByText('2026年12月3日 14:05')).toBeInTheDocument()
    expect(screen.getByText(/6行目/)).toBeInTheDocument()
  })

  it('RD-02 ないレビュー（404）は「このレビューは見つかりません」', async () => {
    vi.mocked(reviewsApi.fetchReview).mockRejectedValue(new ApiError({ status: 404, code: 'NOT_FOUND', detail: '見つかりません' }))
    await setup(['/reviews/999'])
    expect(await screen.findByRole('heading', { name: 'このレビューは見つかりません' })).toBeInTheDocument()
  })

  it('RD-03 404 以外で読めなければ「再読み込み」で読み直せる', async () => {
    vi.mocked(reviewsApi.fetchReview)
      .mockRejectedValueOnce(new ApiError({ status: 0, code: 'NETWORK', detail: 'つながりません' }))
      .mockResolvedValueOnce(review())
    const { user } = await setup(['/reviews/7'])
    expect(await screen.findByRole('alert')).toHaveTextContent('レビューを読み込めませんでした')
    await user.click(screen.getByRole('button', { name: '再読み込み' }))
    expect(await screen.findByRole('heading', { name: '『星の王子さま』' })).toBeInTheDocument()
  })

  it('RD-04 「← 戻る」で、ひとつ前の画面に戻る', async () => {
    vi.mocked(reviewsApi.fetchReview).mockResolvedValue(review())
    const { router, user } = await setup(['/other', '/reviews/7'])
    await screen.findByRole('heading', { name: '『星の王子さま』' })
    // createMemoryHistory は window.history を使わないので、vue-router が残す「ひとつ前」をまねる
    window.history.replaceState({ back: '/other' }, '')
    const back = vi.spyOn(router, 'back')
    await user.click(screen.getByRole('button', { name: '← 戻る' }))
    expect(back).toHaveBeenCalled()
    window.history.replaceState(null, '')
  })

  it('RD-05 ひとつ前の画面がなければ（URL を直接開いたとき）、タイムラインへ移る', async () => {
    vi.mocked(reviewsApi.fetchReview).mockResolvedValue(review())
    const { router, user } = await setup(['/reviews/7'])
    await screen.findByRole('heading', { name: '『星の王子さま』' })
    window.history.replaceState(null, '')
    await user.click(screen.getByRole('button', { name: '← 戻る' }))
    await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe('/'))
  })

  it('RD-06 自分のレビューなら、編集・ステータスの変更で、その場で書きかえる', async () => {
    vi.mocked(reviewsApi.fetchReview).mockResolvedValue(review())
    vi.mocked(reviewsApi.changeStatus).mockResolvedValue(review({ status: 'FINISHED', finishedAt: '2026-12-03T05:05:00.000Z' }))
    vi.mocked(reviewsApi.updateReview).mockResolvedValue(review({ status: 'FINISHED', body: '書き直した' }))
    const { user } = await setup(['/reviews/7'])
    await screen.findByRole('heading', { name: '『星の王子さま』' })
    await user.click(screen.getByRole('button', { name: '読了にする' }))
    expect(await screen.findByText('読了 2026年12月3日')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '編集' }))
    expect(screen.getByRole('radio', { name: '読了' })).toBeChecked()
    await user.click(screen.getByRole('button', { name: '保存' }))
    expect(await screen.findByText('書き直した')).toBeInTheDocument()
  })

  it('RD-07 消したら、タイムラインへ移って知らせる', async () => {
    vi.mocked(reviewsApi.fetchReview).mockResolvedValue(review())
    vi.mocked(reviewsApi.deleteReview).mockResolvedValue(undefined)
    const { router, user } = await setup(['/reviews/7'])
    await screen.findByRole('heading', { name: '『星の王子さま』' })
    await user.click(screen.getByRole('button', { name: '削除' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '削除する' }))
    await waitFor(() => expect(router.currentRoute.value.fullPath).toBe('/'))
    expect(reviewsApi.deleteReview).toHaveBeenCalledWith('7')
    expect(useToastStore().message).toBe('レビューを削除しました')
  })

  it('RD-08 別のレビューへ続けて移ったら、前のレビューの遅れた返事では画面を書きかえない（#57）', async () => {
    let finishOld: (r: Review) => void = () => {}
    let failOld: (e: unknown) => void = () => {}
    vi.mocked(reviewsApi.fetchReview)
      .mockReturnValueOnce(new Promise((resolve) => (finishOld = resolve)))
      .mockResolvedValueOnce(review({ id: '8', bookTitle: '新しいレビュー' }))
      .mockReturnValueOnce(new Promise((_, reject) => (failOld = reject)))
      .mockResolvedValueOnce(review({ id: '8', bookTitle: '新しいレビュー' }))
    const { router } = await setup(['/reviews/7'])
    await router.push('/reviews/8')
    expect(await screen.findByRole('heading', { name: '『新しいレビュー』' })).toBeInTheDocument()
    finishOld(review())
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(screen.getByRole('heading', { name: '『新しいレビュー』' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: '『星の王子さま』' })).not.toBeInTheDocument()

    // 読めなかった返事が遅れて届いても、同じく書きかえない
    await router.push('/reviews/7')
    await router.push('/reviews/8')
    await screen.findByRole('heading', { name: '『新しいレビュー』' })
    failOld(new ApiError({ status: 404, code: 'NOT_FOUND', detail: '見つかりません' }))
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(screen.getByRole('heading', { name: '『新しいレビュー』' })).toBeInTheDocument()
  })

  it('RD-09 ほかの人のレビューに参考になったを付けると数が変わる。消されていたら「このレビューは見つかりません」（#61）', async () => {
    vi.mocked(reviewsApi.fetchReview).mockResolvedValue(review({ user: { id: '2', username: 'sato', displayName: '佐藤' }, helpfulCount: 2 }))
    vi.mocked(helpfulsApi.markHelpful).mockResolvedValue({ helpfulCount: 3, helpfulByMe: true })
    vi.mocked(helpfulsApi.unmarkHelpful).mockRejectedValue(new ApiError({ status: 404, code: 'NOT_FOUND', detail: '見つかりません' }))
    const { user } = await setup(['/reviews/7'])
    await user.click(await screen.findByRole('button', { name: '参考になった 2件' }))
    expect(await screen.findByRole('button', { name: '参考になった 3件' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '参考になった 3件' }))
    expect(await screen.findByRole('heading', { name: 'このレビューは見つかりません' })).toBeInTheDocument()
    expect(useToastStore().message).toBe('このレビューは削除されました')
  })

  it('RD-10 返信すると一覧の一番下に足し、返信数を合わせる。消すと数が減る。レビューが消されていたら「見つかりません」（#65）', async () => {
    const reply = (id: string, body: string) => ({
      id,
      reviewId: '7',
      user: { id: '1', username: 'yamada', displayName: '山田' },
      body,
      createdAt: '2026-12-04T00:00:00.000Z',
    })
    vi.mocked(reviewsApi.fetchReview).mockResolvedValue(review({ replyCount: 1 }))
    vi.mocked(repliesApi.fetchReplies).mockResolvedValue({ items: [reply('1', '前からの返信')], nextCursor: null })
    vi.mocked(repliesApi.createReply)
      .mockResolvedValueOnce({ reply: reply('2', '新しい返信'), replyCount: 2 })
      .mockRejectedValueOnce(new ApiError({ status: 404, code: 'NOT_FOUND', detail: '見つかりません' }))
    vi.mocked(repliesApi.deleteReply).mockResolvedValue({ replyCount: 1 })
    const { user } = await setup(['/reviews/7'])
    expect(await screen.findByText('前からの返信')).toBeInTheDocument()
    expect(screen.getByLabelText('返信 1件')).toBeInTheDocument()

    await user.type(screen.getByRole('textbox', { name: '返信を入力' }), '新しい返信')
    await user.click(screen.getByRole('button', { name: '返信' }))
    expect(await screen.findByText('新しい返信')).toBeInTheDocument()
    const bodies = () => screen.getAllByText(/^(前からの|新しい)返信$/).map((p) => p.textContent)
    expect(bodies()).toEqual(['前からの返信', '新しい返信'])
    expect(screen.getByLabelText('返信 2件')).toBeInTheDocument()

    const first = screen.getByText('前からの返信').closest('article') as HTMLElement
    await user.click(within(first).getByRole('button', { name: '削除' }))
    await user.click(within(screen.getByRole('dialog', { name: 'この返信を削除しますか？ 元に戻せません。' })).getByRole('button', { name: '削除する' }))
    await waitFor(() => expect(screen.getByLabelText('返信 1件')).toBeInTheDocument())
    expect(screen.queryByText('前からの返信')).not.toBeInTheDocument()

    await user.type(screen.getByRole('textbox', { name: '返信を入力' }), 'もう1つ')
    await user.click(screen.getByRole('button', { name: '返信' }))
    expect(await screen.findByRole('heading', { name: 'このレビューは見つかりません' })).toBeInTheDocument()
  })

  it('RD-11 消そうとした返信がもうなければ（404）、読み直して一覧と数を今の状態にする。レビューごと消されていたら「見つかりません」（#69）', async () => {
    const reply = (id: string, body: string) => ({
      id,
      reviewId: '7',
      user: { id: '1', username: 'yamada', displayName: '山田' },
      body,
      createdAt: '2026-12-04T00:00:00.000Z',
    })
    const notFound = new ApiError({ status: 404, code: 'NOT_FOUND', detail: '見つかりません' })
    vi.mocked(reviewsApi.fetchReview)
      .mockResolvedValueOnce(review({ replyCount: 2 }))
      .mockResolvedValueOnce(review({ replyCount: 1 }))
      .mockRejectedValueOnce(notFound)
    vi.mocked(repliesApi.fetchReplies)
      .mockResolvedValueOnce({ items: [reply('1', '返信A'), reply('2', '返信B')], nextCursor: null })
      .mockResolvedValueOnce({ items: [reply('2', '返信B')], nextCursor: null })
    vi.mocked(repliesApi.deleteReply).mockRejectedValue(notFound)
    const { user } = await setup(['/reviews/7'])
    const remove = async (body: string) => {
      await user.click(within(screen.getByText(body).closest('article') as HTMLElement).getByRole('button', { name: '削除' }))
      await user.click(within(screen.getByRole('dialog', { name: 'この返信を削除しますか？ 元に戻せません。' })).getByRole('button', { name: '削除する' }))
    }

    // 返信Aは、ほかの窓で消してあった
    await screen.findByText('返信A')
    await remove('返信A')
    await waitFor(() => expect(useToastStore().message).toBe('この返信はすでに削除されています'))
    expect(await screen.findByLabelText('返信 1件')).toBeInTheDocument()
    expect(await screen.findByText('返信B')).toBeInTheDocument()
    expect(screen.queryByText('返信A')).not.toBeInTheDocument()

    // レビューごと消されていた
    await remove('返信B')
    expect(await screen.findByRole('heading', { name: 'このレビューは見つかりません' })).toBeInTheDocument()
  })
})
