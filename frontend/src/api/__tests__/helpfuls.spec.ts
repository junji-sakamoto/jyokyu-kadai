// 参考になったの窓口を、正しいメソッドとパスで呼ぶか（docs/テスト設計/04_画面のロジック.md HA-01〜02。docs/機能定義書/03_参考になった.md 7章）
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { apiRequest } from '../client'
import { markHelpful, unmarkHelpful } from '../helpfuls'

vi.mock('../client', () => ({ apiRequest: vi.fn<typeof apiRequest>() }))

describe('api/helpfuls', () => {
  beforeEach(() => {
    vi.mocked(apiRequest).mockReset()
  })

  it('HA-01 付けるは PUT /reviews/{id}/helpful。返ってきた数と状態をそのまま返す', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ helpfulCount: 4, helpfulByMe: true })
    expect(await markHelpful('12')).toEqual({ helpfulCount: 4, helpfulByMe: true })
    expect(apiRequest).toHaveBeenCalledWith('PUT', '/reviews/12/helpful')
  })

  it('HA-02 取り消すは DELETE /reviews/{id}/helpful。ID は URL で使えない文字も壊さない', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ helpfulCount: 3, helpfulByMe: false })
    expect(await unmarkHelpful('12')).toEqual({ helpfulCount: 3, helpfulByMe: false })
    expect(apiRequest).toHaveBeenCalledWith('DELETE', '/reviews/12/helpful')
    await unmarkHelpful('a/b')
    expect(apiRequest).toHaveBeenLastCalledWith('DELETE', '/reviews/a%2Fb/helpful')
  })
})
