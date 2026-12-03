// 文字数の数え方（docs/テスト設計/04_画面のロジック.md TX-01〜02）
import { describe, expect, it } from 'vitest'
import { countChars } from '../text'

describe('countChars', () => {
  it('TX-01 全角も半角も絵文字も1文字と数える', () => {
    expect(countChars('abc')).toBe(3)
    expect(countChars('あいう')).toBe(3)
    expect(countChars('📚📚')).toBe(2)
  })

  it('TX-02 前後の空白と改行は数えない', () => {
    expect(countChars('  あ \n')).toBe(1)
  })
})
