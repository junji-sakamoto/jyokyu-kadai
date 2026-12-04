// レビューの窓口を、正しいメソッドとパスで呼ぶか（docs/テスト設計/04_画面のロジック.md RA-01〜03。docs/機能定義書/02_読書レビューとタイムライン.md 7章）
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { apiRequest } from '../client'
import { fetchReview, fetchTimeline } from '../reviews'

vi.mock('../client', () => ({ apiRequest: vi.fn<typeof apiRequest>() }))

describe('api/reviews', () => {
  beforeEach(() => {
    vi.mocked(apiRequest).mockReset().mockResolvedValue(undefined)
  })

  it('RA-01 タイムラインは、初めは続きの印なしで GET /reviews', async () => {
    await fetchTimeline()
    await fetchTimeline(null)
    expect(apiRequest).toHaveBeenNthCalledWith(1, 'GET', '/reviews')
    expect(apiRequest).toHaveBeenNthCalledWith(2, 'GET', '/reviews')
  })

  it('RA-02 続きの印は、URL で使えない文字も壊さずに送る', async () => {
    await fetchTimeline('ab+c/d=')
    expect(apiRequest).toHaveBeenCalledWith('GET', '/reviews?cursor=ab%2Bc%2Fd%3D')
  })

  it('RA-03 詳細は GET /reviews/{id}', async () => {
    await fetchReview('12')
    expect(apiRequest).toHaveBeenCalledWith('GET', '/reviews/12')
  })
})
