// レビューの窓口を、正しいメソッドとパスで呼ぶか（docs/テスト設計/04_画面のロジック.md RA-01〜10。docs/機能定義書/02_読書レビューとタイムライン.md 7章）
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { apiRequest } from '../client'
import { changeStatus, createReview, deleteReview, fetchReview, fetchTimeline, updateReview, type ReviewInput } from '../reviews'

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

  const input: ReviewInput = { bookTitle: '星の王子さま', author: '', status: 'FINISHED', rating: 5, body: '1行目\n2行目' }
  const sentForm = () => {
    const form = vi.mocked(apiRequest).mock.calls[0]?.[2]
    expect(form).toBeInstanceOf(FormData)
    return Object.fromEntries((form as FormData).entries())
  }

  it('RA-04 投稿は POST /reviews。すべての項目を multipart（FormData）で送る', async () => {
    await createReview(input)
    expect(apiRequest).toHaveBeenCalledWith('POST', '/reviews', expect.any(FormData))
    expect(sentForm()).toEqual({ bookTitle: '星の王子さま', author: '', status: 'FINISHED', rating: '5', body: '1行目\n2行目' })
  })

  it('RA-05 修正は PUT /reviews/{id}。変えない項目も含めて、すべて送る', async () => {
    await updateReview('12', input)
    expect(apiRequest).toHaveBeenCalledWith('PUT', '/reviews/12', expect.any(FormData))
    expect(Object.keys(sentForm())).toEqual(['bookTitle', 'author', 'status', 'rating', 'body'])
  })

  it('RA-06 ステータスの変更は PATCH /reviews/{id}/status に JSON で送る', async () => {
    await changeStatus('12', 'READING')
    expect(apiRequest).toHaveBeenCalledWith('PATCH', '/reviews/12/status', { status: 'READING' })
  })

  it('RA-07 削除は DELETE /reviews/{id}', async () => {
    await deleteReview('12')
    expect(apiRequest).toHaveBeenCalledWith('DELETE', '/reviews/12')
  })

  it('RA-08 写真があれば photo として、ファイルのまま一緒に送る（#73）', async () => {
    const photo = new File(['x'], 'book.jpg', { type: 'image/jpeg' })
    await createReview({ ...input, photo })
    const sent = sentForm()
    expect(sent.photo).toBeInstanceOf(File)
    expect((sent.photo as File).name).toBe('book.jpg')
    expect(sent).not.toHaveProperty('removePhoto')
  })

  it('RA-09 写真を外すときだけ removePhoto=true を送る。false なら送らない（#73）', async () => {
    await updateReview('12', { ...input, removePhoto: true })
    expect(sentForm()).toMatchObject({ removePhoto: 'true' })
    expect(sentForm()).not.toHaveProperty('photo')
    vi.mocked(apiRequest).mockClear()
    await updateReview('12', { ...input, removePhoto: false })
    expect(sentForm()).not.toHaveProperty('removePhoto')
  })

  it('RA-10 「フォロー中」のタブだけ tab=following を送る。続きの印も一緒に送る（F-30。#90）', async () => {
    await fetchTimeline(null, 'all')
    expect(apiRequest).toHaveBeenLastCalledWith('GET', '/reviews')
    await fetchTimeline(null, 'following')
    expect(apiRequest).toHaveBeenLastCalledWith('GET', '/reviews?tab=following')
    await fetchTimeline('ab+c', 'following')
    expect(apiRequest).toHaveBeenLastCalledWith('GET', '/reviews?tab=following&cursor=ab%2Bc')
  })
})
