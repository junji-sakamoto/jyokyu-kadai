// 参考になったのボタン（docs/テスト設計/05_画面の部品.md HB-01〜06。docs/機能定義書/03_参考になった.md UC-7、4.3、5章）
import { render, screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/api/client'
import * as helpfulsApi from '@/api/helpfuls'
import type { HelpfulState } from '@/api/helpfuls'
import { useToastStore } from '@/stores/toast'
import HelpfulButton from '../HelpfulButton.vue'

vi.mock('@/api/helpfuls')

/** 返事をあとから返せるようにする（返事を待つあいだの画面を確かめるため） */
function deferred() {
  let resolve: (state: HelpfulState) => void = () => {}
  const promise = new Promise<HelpfulState>((res) => {
    resolve = res
  })
  return { promise, resolve }
}

/** 親のまね：update を受けたら、その値を props に入れ直す（ReviewItem → 画面と同じ流れ） */
function setup(props: { count: number; byMe: boolean }) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const result = render(HelpfulButton, {
    props: { reviewId: '7', ...props },
    global: { plugins: [pinia] },
  })
  const onUpdate = async () => {
    const updates = result.emitted<[HelpfulState]>().update ?? []
    const last = updates[updates.length - 1]?.[0]
    if (last) await result.rerender({ reviewId: '7', count: last.helpfulCount, byMe: last.helpfulByMe })
  }
  return { ...result, onUpdate, user: userEvent.setup() }
}

const button = () => screen.getByRole('button')

describe('HelpfulButton', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it('HB-01 名前はいつも「参考になった N件」。付けていなければ枠だけ、付けていれば塗りつぶして押された状態（aria-pressed）。0件でも「0」', async () => {
    const { rerender } = setup({ count: 0, byMe: false })
    expect(button()).toHaveAccessibleName('参考になった 0件')
    expect(button()).toHaveAttribute('aria-pressed', 'false')
    expect(button()).not.toHaveClass('on')
    expect(button()).toHaveTextContent('参考になった 0')

    await rerender({ reviewId: '7', count: 4, byMe: true })
    expect(button()).toHaveAccessibleName('参考になった 4件')
    expect(button()).toHaveAttribute('aria-pressed', 'true')
    expect(button()).toHaveClass('on')
  })

  it('HB-02 押すと返事を待たずに塗りつぶして数を1増やし、返ってきた数で合わせる', async () => {
    const reply = deferred()
    vi.mocked(helpfulsApi.markHelpful).mockReturnValue(reply.promise)
    const { user, emitted, onUpdate } = setup({ count: 3, byMe: false })
    await user.click(button())
    expect(helpfulsApi.markHelpful).toHaveBeenCalledWith('7')
    expect(button()).toHaveAccessibleName('参考になった 4件')
    expect(button()).toHaveAttribute('aria-pressed', 'true')

    // ほかの人も同じころに付けていて、サーバーの数は5
    reply.resolve({ helpfulCount: 5, helpfulByMe: true })
    await waitFor(() => expect(emitted().update).toEqual([[{ helpfulCount: 5, helpfulByMe: true }]]))
    await onUpdate()
    expect(button()).toHaveAccessibleName('参考になった 5件')
    expect(button()).toHaveAttribute('aria-pressed', 'true')
  })

  it('HB-03 付けているときに押すと、取り消して数を1減らす', async () => {
    const reply = deferred()
    vi.mocked(helpfulsApi.unmarkHelpful).mockReturnValue(reply.promise)
    const { user, emitted } = setup({ count: 4, byMe: true })
    await user.click(button())
    expect(helpfulsApi.unmarkHelpful).toHaveBeenCalledWith('7')
    expect(button()).toHaveAccessibleName('参考になった 3件')
    expect(button()).toHaveAttribute('aria-pressed', 'false')
    reply.resolve({ helpfulCount: 3, helpfulByMe: false })
    await waitFor(() => expect(emitted().update).toEqual([[{ helpfulCount: 3, helpfulByMe: false }]]))
  })

  it('HB-04 返事が来るまでは、もう一度押しても送らない。押せなくしてもフォーカスはボタンに残る', async () => {
    const reply = deferred()
    vi.mocked(helpfulsApi.markHelpful).mockReturnValue(reply.promise)
    const { user, onUpdate } = setup({ count: 3, byMe: false })
    button().focus()
    await user.keyboard('{Enter}')
    expect(button()).toHaveAttribute('aria-disabled', 'true')
    await user.keyboard('{Enter}')
    await user.click(button())
    expect(helpfulsApi.markHelpful).toHaveBeenCalledTimes(1)
    expect(helpfulsApi.unmarkHelpful).not.toHaveBeenCalled()
    expect(button()).toHaveAccessibleName('参考になった 4件')
    expect(button()).toHaveAttribute('aria-pressed', 'true')
    expect(button()).toHaveFocus()

    reply.resolve({ helpfulCount: 4, helpfulByMe: true })
    await waitFor(() => expect(button()).toHaveAttribute('aria-disabled', 'false'))
    await onUpdate()
    expect(button()).toHaveFocus()
  })

  it('HB-05 失敗したら押す前に戻し、付ける・取り消すで別のお知らせを出す', async () => {
    vi.mocked(helpfulsApi.markHelpful).mockRejectedValue(new ApiError({ status: 0, code: 'NETWORK', detail: 'つながりません' }))
    vi.mocked(helpfulsApi.unmarkHelpful).mockRejectedValue(new Error('500'))
    const { user, rerender, emitted } = setup({ count: 3, byMe: false })
    await user.click(button())
    await waitFor(() => expect(button()).toHaveAttribute('aria-disabled', 'false'))
    expect(button()).toHaveAccessibleName('参考になった 3件')
    expect(button()).toHaveAttribute('aria-pressed', 'false')
    expect(useToastStore().message).toBe('参考になったを付けられませんでした。もう一度お試しください')
    expect(useToastStore().isError).toBe(true)

    await rerender({ reviewId: '7', count: 4, byMe: true })
    await user.click(button())
    await waitFor(() => expect(useToastStore().message).toBe('参考になったを取り消せませんでした。もう一度お試しください'))
    expect(button()).toHaveAccessibleName('参考になった 4件')
    expect(button()).toHaveAttribute('aria-pressed', 'true')
    expect(emitted().update).toBeUndefined()
  })

  it('HB-06 レビューが消されていたら（404）、「このレビューは削除されました」と出して親に知らせる', async () => {
    vi.mocked(helpfulsApi.markHelpful).mockRejectedValue(new ApiError({ status: 404, code: 'NOT_FOUND', detail: '見つかりません' }))
    const { user, emitted } = setup({ count: 0, byMe: false })
    await user.click(button())
    await waitFor(() => expect(emitted().gone).toHaveLength(1))
    expect(useToastStore().message).toBe('このレビューは削除されました')
    expect(emitted().update).toBeUndefined()
  })
})
