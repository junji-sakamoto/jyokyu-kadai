// 返信の入力欄（docs/テスト設計/05_画面の部品.md RF-01〜06。docs/画面設計.md 8章・13章、docs/機能定義書/04_返信.md UC-8）
import { render, screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/api/client'
import * as repliesApi from '@/api/replies'
import type { CreatedReply } from '@/api/replies'
import { useToastStore } from '@/stores/toast'
import ReplyForm from '../ReplyForm.vue'

vi.mock('@/api/replies')

const created: CreatedReply = {
  reply: { id: '3', reviewId: '7', user: { id: '2', username: 'sato', displayName: '佐藤' }, body: '私も', createdAt: '2026-12-04T00:00:00.000Z' },
  replyCount: 3,
}

function setup() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const result = render(ReplyForm, { props: { reviewId: '7' }, global: { plugins: [pinia] } })
  return { ...result, u: userEvent.setup() }
}

const box = () => screen.getByRole('textbox', { name: '返信を入力' })
const send = () => screen.getByRole('button', { name: '返信' })

describe('ReplyForm', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it('RF-01 「返信を入力」の欄と「残り 280」。何も入れていなければ押せず、理由を読み上げにも伝える', async () => {
    const { u } = setup()
    expect(box()).toHaveAttribute('placeholder', '返信を入力')
    expect(screen.getByText('残り 280')).toHaveClass('counter')
    expect(send()).toBeDisabled()
    expect(send()).toHaveAccessibleDescription('返信を入力してください')
    // 押そうとすると、お知らせで理由を出す
    await u.click(send().parentElement as HTMLElement)
    expect(useToastStore().message).toBe('返信を入力してください')
    expect(repliesApi.createReply).not.toHaveBeenCalled()
  })

  it('RF-02 残りの文字数：20以下で色を変え、超えたらマイナスにして押せなくする', async () => {
    const { u } = setup()
    await u.click(box())
    await u.paste('あ'.repeat(260))
    expect(screen.getByText('残り 20')).toHaveClass('warn')
    expect(send()).toBeEnabled()
    await u.paste('あ'.repeat(21))
    expect(screen.getByText('残り -1')).toHaveClass('over')
    expect(send()).toHaveAccessibleDescription('280文字以内にしてください（今は281文字）')
  })

  it('RF-03 返信できたら、前後の空白を取って送り、欄を空にして「返信しました」。作った返信と返信数を知らせる', async () => {
    vi.mocked(repliesApi.createReply).mockResolvedValue(created)
    const { u, emitted } = setup()
    await u.type(box(), '  私も{Enter}読みます  ')
    await u.click(send())
    expect(repliesApi.createReply).toHaveBeenCalledWith('7', '私も\n読みます')
    await waitFor(() => expect(emitted().created).toEqual([[created.reply, 3]]))
    expect(box()).toHaveValue('')
    expect(useToastStore().message).toBe('返信しました')
  })

  it('RF-04 返信できなかったら、お知らせを出し、入力した内容は残す', async () => {
    vi.mocked(repliesApi.createReply).mockRejectedValue(new ApiError({ status: 0, code: 'NETWORK', detail: 'つながりません' }))
    const { u, emitted } = setup()
    await u.type(box(), '私も')
    await u.click(send())
    await waitFor(() => expect(useToastStore().message).toBe('返信できませんでした。もう一度お試しください'))
    expect(useToastStore().isError).toBe(true)
    expect(box()).toHaveValue('私も')
    expect(emitted().created).toBeUndefined()
  })

  it('RF-05 送っているあいだは押せない（同じ返信が2つできない）', async () => {
    let finish: (value: CreatedReply) => void = () => {}
    vi.mocked(repliesApi.createReply).mockReturnValue(new Promise((resolve) => (finish = resolve)))
    const { u } = setup()
    await u.type(box(), '私も')
    await u.click(send())
    expect(send()).toBeDisabled()
    await u.click(send().parentElement as HTMLElement)
    expect(repliesApi.createReply).toHaveBeenCalledTimes(1)
    finish(created)
    await waitFor(() => expect(box()).toHaveValue(''))
  })

  it('RF-06 サーバーの本文の誤りは欄の下に出す。レビューが消されていたら（404）親に知らせる', async () => {
    vi.mocked(repliesApi.createReply)
      .mockRejectedValueOnce(
        new ApiError({ status: 400, code: 'VALIDATION_FAILED', detail: '入力に誤り', errors: { body: ['返信を入力してください'] } }),
      )
      .mockRejectedValueOnce(new ApiError({ status: 404, code: 'NOT_FOUND', detail: '見つかりません' }))
    const { u, emitted } = setup()
    await u.type(box(), '私も')
    await u.click(send())
    await waitFor(() => expect(box()).toHaveAccessibleDescription(/返信を入力してください/))
    expect(box()).toHaveAttribute('aria-invalid', 'true')
    await u.click(send())
    await waitFor(() => expect(emitted().gone).toHaveLength(1))
  })
})
