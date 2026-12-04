// 返信の窓口を、正しいメソッドとパスで呼ぶか（docs/テスト設計/04_画面のロジック.md PA-01〜03。docs/機能定義書/04_返信.md 7章）
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { apiRequest } from '../client'
import { createReply, deleteReply, fetchReplies } from '../replies'

vi.mock('../client', () => ({ apiRequest: vi.fn<typeof apiRequest>() }))

describe('api/replies', () => {
  beforeEach(() => {
    vi.mocked(apiRequest).mockReset().mockResolvedValue(undefined)
  })

  it('PA-01 一覧は GET /reviews/{id}/replies。続きの印は、URL で使えない文字も壊さずに送る', async () => {
    await fetchReplies('7')
    await fetchReplies('7', null)
    await fetchReplies('7', 'ab+c/d=')
    expect(apiRequest).toHaveBeenNthCalledWith(1, 'GET', '/reviews/7/replies')
    expect(apiRequest).toHaveBeenNthCalledWith(2, 'GET', '/reviews/7/replies')
    expect(apiRequest).toHaveBeenNthCalledWith(3, 'GET', '/reviews/7/replies?cursor=ab%2Bc%2Fd%3D')
  })

  it('PA-02 返信は POST /reviews/{id}/replies に JSON で本文を送り、作った返信と返信数を返す', async () => {
    const created = { reply: { id: '3' }, replyCount: 3 }
    vi.mocked(apiRequest).mockResolvedValue(created)
    expect(await createReply('7', '私も読み返してみます')).toBe(created)
    expect(apiRequest).toHaveBeenCalledWith('POST', '/reviews/7/replies', { body: '私も読み返してみます' })
  })

  it('PA-03 削除は DELETE /replies/{id}。新しい返信数を返す', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ replyCount: 1 })
    expect(await deleteReply('3')).toEqual({ replyCount: 1 })
    expect(apiRequest).toHaveBeenCalledWith('DELETE', '/replies/3')
  })
})
