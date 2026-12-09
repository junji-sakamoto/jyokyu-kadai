// 返信の一覧（docs/テスト設計/05_画面の部品.md RL-01〜09。docs/画面設計.md 8章、docs/機能定義書/04_返信.md 4.2・4.3）
import { render, screen, waitFor, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { ApiError } from '@/api/client'
import * as repliesApi from '@/api/replies'
import type { User } from '@/api/auth'
import type { Reply, ReplyPage } from '@/api/replies'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import ReplyList from '../ReplyList.vue'

vi.mock('@/api/replies')

const NOW = new Date('2026-12-04T03:00:00.000Z')
// ログインしている本人（ストアにはメールアドレスも入る。#88）
const ME = { id: '1', username: 'yamada', displayName: '山田', email: 'yamada@example.com' }
const OTHER = { id: '2', username: 'sato', displayName: '佐藤' }

const reply = (id: number, user: User = ME): Reply => ({
  id: String(id),
  reviewId: '7',
  user,
  body: `返信${id}`,
  createdAt: '2026-12-04T02:57:00.000Z',
})
const page = (items: Reply[], nextCursor: string | null = null): ReplyPage => ({ items, nextCursor })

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

/** 名前のリンク（S-5）を作れるように渡すルーター（#88） */
function profileRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: { template: '<p>一覧</p>' } },
      { path: '/users/:username', name: 'profile', component: { template: '<p>プロフィール</p>' } },
    ],
  })
}

function setup() {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().user = ME
  // 1件もなくなったときにフォーカスを移す、入力欄の代わり
  render({ template: '<textarea id="reply-body" aria-label="返信を入力"></textarea>' })
  const result = render(ReplyList, { props: { reviewId: '7' }, global: { plugins: [pinia, profileRouter()] } })
  render(ConfirmDialog, { global: { plugins: [pinia] } })
  return { ...result, u: userEvent.setup() }
}

const bodies = () => screen.queryAllByText(/^返信\d+$/).map((p) => p.textContent)
const item = (body: string) => screen.getByText(body).closest('article') as HTMLElement
const confirmDialog = () => screen.getByRole('dialog', { name: 'この返信を削除しますか？ 元に戻せません。' })

describe('ReplyList', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    observed = []
    vi.stubGlobal('IntersectionObserver', FakeObserver)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('RL-01 返ってきた順（古い順）に、表示名、@ID、日時、本文を出す。自分の返信にだけ「削除」', async () => {
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
    vi.mocked(repliesApi.fetchReplies).mockResolvedValue(page([reply(1, OTHER), reply(2)]))
    setup()
    await waitFor(() => expect(bodies()).toEqual(['返信1', '返信2']))
    expect(repliesApi.fetchReplies).toHaveBeenCalledWith('7')
    const first = within(item('返信1'))
    expect(first.getByText('佐藤')).toBeInTheDocument()
    expect(first.getByText('@sato')).toBeInTheDocument()
    expect(first.getByText('3分前')).toHaveAttribute('title', '2026年12月4日 11:57')
    expect(first.queryByRole('button', { name: '削除' })).not.toBeInTheDocument()
    expect(within(item('返信2')).getByRole('button', { name: '削除' })).toHaveClass('text-danger')
  })

  it('RL-02 1件もなければ「まだ返信はありません」。続きがなければ、下の端には何も出さない', async () => {
    vi.mocked(repliesApi.fetchReplies).mockResolvedValue(page([]))
    setup()
    expect(await screen.findByText('まだ返信はありません')).toBeInTheDocument()
    expect(observed).toHaveLength(0)
  })

  it('RL-03 初めに読めなかったら「返信を読み込めませんでした」。「再読み込み」で読み直せる。レビューが消されていたら親に知らせる', async () => {
    vi.mocked(repliesApi.fetchReplies)
      .mockRejectedValueOnce(new ApiError({ status: 0, code: 'NETWORK', detail: 'つながりません' }))
      .mockResolvedValueOnce(page([reply(1)]))
      .mockRejectedValueOnce(new ApiError({ status: 404, code: 'NOT_FOUND', detail: '見つかりません' }))
    const { u, emitted } = setup()
    expect(await screen.findByText('返信を読み込めませんでした')).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: '再読み込み' }))
    await waitFor(() => expect(bodies()).toEqual(['返信1']))
    expect(emitted().gone).toBeUndefined()

    // 別のレビューを開いたら、そのレビューは消されていた
    const pinia = createPinia()
    setActivePinia(pinia)
    const other = render(ReplyList, { props: { reviewId: '8' }, global: { plugins: [pinia] } })
    await waitFor(() => expect(other.emitted().gone).toHaveLength(1))
  })

  it('RL-04 下の端が見えたら、続きの印を送って次を足す。読めなかったら「再読み込み」で読み直す', async () => {
    vi.mocked(repliesApi.fetchReplies)
      .mockResolvedValueOnce(page([reply(1), reply(2)], 'c1'))
      .mockRejectedValueOnce(new ApiError({ status: 0, code: 'NETWORK', detail: 'つながりません' }))
      .mockResolvedValueOnce(page([reply(3), reply(4)], null))
    const { u } = setup()
    await waitFor(() => expect(bodies()).toEqual(['返信1', '返信2']))
    fire()
    expect(await screen.findByText('読み込めませんでした')).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: '再読み込み' }))
    await waitFor(() => expect(bodies()).toEqual(['返信1', '返信2', '返信3', '返信4']))
    expect(repliesApi.fetchReplies).toHaveBeenLastCalledWith('7', 'c1')
    // 続きがなくなったら、下の端は消す
    expect(observed).toHaveLength(0)
  })

  it('RL-05 「削除」は S-8 で確かめる。キャンセルなら消さず、「削除する」で外して返信数を知らせる。失敗したら知らせる', async () => {
    vi.mocked(repliesApi.fetchReplies).mockResolvedValue(page([reply(1), reply(2)]))
    vi.mocked(repliesApi.deleteReply)
      .mockRejectedValueOnce(new ApiError({ status: 0, code: 'NETWORK', detail: 'つながりません' }))
      .mockResolvedValueOnce({ replyCount: 1 })
    const { u, emitted } = setup()
    await waitFor(() => expect(bodies()).toHaveLength(2))
    const remove = () => u.click(within(item('返信1')).getByRole('button', { name: '削除' }))

    await remove()
    await u.click(within(confirmDialog()).getByRole('button', { name: 'キャンセル' }))
    expect(repliesApi.deleteReply).not.toHaveBeenCalled()

    await remove()
    await u.click(within(confirmDialog()).getByRole('button', { name: '削除する' }))
    await waitFor(() => expect(useToastStore().message).toBe('削除できませんでした。もう一度お試しください'))
    expect(bodies()).toEqual(['返信1', '返信2'])

    await remove()
    await u.click(within(confirmDialog()).getByRole('button', { name: '削除する' }))
    await waitFor(() => expect(bodies()).toEqual(['返信2']))
    expect(repliesApi.deleteReply).toHaveBeenLastCalledWith('1')
    expect(emitted().count).toEqual([[1]])
    expect(useToastStore().message).toBe('返信を削除しました')
  })

  it('RL-08 消そうとした返信がもうなければ（404）、「もう一度お試しください」は出さず、親に読み直しを頼む（#69）', async () => {
    vi.mocked(repliesApi.fetchReplies).mockResolvedValue(page([reply(1)]))
    vi.mocked(repliesApi.deleteReply).mockRejectedValue(new ApiError({ status: 404, code: 'NOT_FOUND', detail: '見つかりません' }))
    const { u, emitted } = setup()
    await waitFor(() => expect(bodies()).toHaveLength(1))
    await u.click(within(item('返信1')).getByRole('button', { name: '削除' }))
    await u.click(within(confirmDialog()).getByRole('button', { name: '削除する' }))
    await waitFor(() => expect(emitted().stale).toHaveLength(1))
    expect(useToastStore().message).not.toBe('削除できませんでした。もう一度お試しください')
    expect(emitted().count).toBeUndefined()
  })

  it('RL-06 消したら次の返信へフォーカスを移す。最後なら1つ前、1件もなくなったら入力欄へ', async () => {
    vi.mocked(repliesApi.fetchReplies).mockResolvedValue(page([reply(1), reply(2), reply(3)]))
    vi.mocked(repliesApi.deleteReply).mockResolvedValue({ replyCount: 0 })
    const { u } = setup()
    await waitFor(() => expect(bodies()).toHaveLength(3))
    const remove = async (body: string) => {
      await u.click(within(item(body)).getByRole('button', { name: '削除' }))
      await u.click(within(confirmDialog()).getByRole('button', { name: '削除する' }))
    }
    await remove('返信2')
    await waitFor(() => expect(item('返信3')).toHaveFocus())
    await remove('返信3')
    await waitFor(() => expect(item('返信1')).toHaveFocus())
    await remove('返信1')
    await waitFor(() => expect(screen.getByRole('textbox', { name: '返信を入力' })).toHaveFocus())
    expect(screen.getByText('まだ返信はありません')).toBeInTheDocument()
  })

  it('RL-07 返信できたものは一番下に足す。続きがあるあいだは足さず、続きを読んだときに1回だけ出す', async () => {
    vi.mocked(repliesApi.fetchReplies)
      .mockResolvedValueOnce(page([reply(1)], 'c1'))
      .mockResolvedValueOnce(page([reply(2), reply(3)], null))
    const list: { append?: (r: Reply) => void } = {}
    const pinia = createPinia()
    setActivePinia(pinia)
    useAuthStore().user = ME
    render(
      {
        components: { ReplyList },
        setup: () => ({ list }),
        template: '<ReplyList :ref="(el) => { if (el) list.append = el.append }" review-id="7" />',
      },
      { global: { plugins: [pinia, profileRouter()] } },
    )
    await waitFor(() => expect(bodies()).toEqual(['返信1']))
    list.append?.(reply(3))
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(bodies()).toEqual(['返信1'])

    fire()
    await waitFor(() => expect(bodies()).toEqual(['返信1', '返信2', '返信3']))
    list.append?.(reply(4))
    await waitFor(() => expect(bodies()).toEqual(['返信1', '返信2', '返信3', '返信4']))
  })
  it('RL-09 返信した人の表示名と @ID は、その人の S-5 へのリンク（F-67。#88）', async () => {
    vi.mocked(repliesApi.fetchReplies).mockResolvedValue(page([reply(1, OTHER)]))
    setup()
    await waitFor(() => expect(bodies()).toEqual(['返信1']))
    expect(within(item('返信1')).getByRole('link', { name: /^佐藤\s*@sato$/ })).toHaveAttribute('href', '/users/sato')
  })

  it('RL-10 表示名のリンクには吹き出しを付ける。自分の返信なら「自分のページ」（#122）', async () => {
    vi.mocked(repliesApi.fetchReplies).mockResolvedValue(page([reply(1, OTHER), reply(2)]))
    setup()
    await waitFor(() => expect(bodies()).toEqual(['返信1', '返信2']))
    expect(within(item('返信1')).getByRole('link', { name: /^佐藤\s*@sato$/ })).toHaveAccessibleDescription(
      '佐藤さんのページを開きます（フォローはここから）',
    )
    expect(within(item('返信2')).getByRole('link', { name: /^山田\s*@yamada$/ })).toHaveAccessibleDescription(
      '自分のページを開きます',
    )
  })

})
