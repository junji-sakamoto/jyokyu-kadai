// 写真の入力チェック（docs/テスト設計/04_画面のロジック.md VH-01〜03。根拠：機能定義書 05 4.2、画面設計 13章）
import { describe, expect, it } from 'vitest'
import { PHOTO_MAX_BYTES, validatePhoto } from '../photo'

const file = (type: string, size = 1000) => ({ type, size })

describe('validatePhoto', () => {
  it('VH-01 JPEG・PNG・WebP は問題なし', () => {
    for (const type of ['image/jpeg', 'image/png', 'image/webp']) expect(validatePhoto(file(type))).toBeNull()
  })

  it('VH-02 ほかの種類（GIF、PDF、種類が分からない）は形式の文言', () => {
    for (const type of ['image/gif', 'application/pdf', '']) {
      expect(validatePhoto(file(type))).toBe('写真は JPEG、PNG、WebP のどれかにしてください')
    }
    // 形式も大きさも違うときは、形式を先に出す
    expect(validatePhoto(file('image/gif', PHOTO_MAX_BYTES + 1))).toBe('写真は JPEG、PNG、WebP のどれかにしてください')
  })

  it('VH-03 大きさの境目：5MB（5,242,880 バイト）ちょうどは問題なし、1バイト超えると文言', () => {
    expect(PHOTO_MAX_BYTES).toBe(5_242_880)
    expect(validatePhoto(file('image/png', PHOTO_MAX_BYTES))).toBeNull()
    expect(validatePhoto(file('image/png', PHOTO_MAX_BYTES + 1))).toBe('写真は5MBまでです')
  })
})
