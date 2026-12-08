// 日時の出し方（docs/テスト設計/04_画面のロジック.md DT-01〜08。docs/画面設計.md 7章）
import { describe, expect, it } from 'vitest'
import { formatDate, formatDateTime, formatFullDate, formatRelative, formatYearMonth } from '../datetime'

/** 今：日本の時刻で 2026年12月4日 12:00（世界標準時 03:00） */
const NOW = new Date('2026-12-04T03:00:00.000Z')
const before = (ms: number) => new Date(NOW.getTime() - ms).toISOString()
const MIN = 60_000
const HOUR = 60 * MIN

describe('formatRelative', () => {
  it.each([
    ['0秒前', 0, 'たった今'],
    ['59秒前', 59_000, 'たった今'],
    ['ちょうど1分前', MIN, '1分前'],
    ['59分59秒前', HOUR - 1000, '59分前'],
    ['ちょうど1時間前', HOUR, '1時間前'],
    ['23時間59分前', 24 * HOUR - MIN, '23時間前'],
  ])('DT-01 %s は「%s」', (_label, ms, expected) => {
    expect(formatRelative(before(ms), NOW)).toBe(expected)
  })

  it('DT-02 ちょうど24時間前からは、今年なら月日', () => {
    expect(formatRelative(before(24 * HOUR), NOW)).toBe('12月3日')
  })

  it('DT-03 去年より前は年月日', () => {
    expect(formatRelative('2025-12-01T03:00:00.000Z', NOW)).toBe('2025年12月1日')
  })

  it('DT-04 未来の日時（パソコンの時計のずれ）は「たった今」', () => {
    expect(formatRelative(new Date(NOW.getTime() + 5 * MIN).toISOString(), NOW)).toBe('たった今')
  })
})

describe('日本の時刻に直す', () => {
  it('DT-05 世界標準時の 12月31日 15:00 は、日本では 1月1日 0:00（年が変わる）', () => {
    const iso = '2025-12-31T15:00:00.000Z'
    expect(formatFullDate(iso)).toBe('2026年1月1日')
    expect(formatDateTime(iso)).toBe('2026年1月1日 0:00')
    expect(formatDate(iso, NOW)).toBe('1月1日')
  })

  it('DT-06 正確な日時は、分を2桁で出す', () => {
    expect(formatDateTime('2026-12-03T05:05:00.000Z')).toBe('2026年12月3日 14:05')
  })

  it('DT-07 年をまたいだ「今」から見ると、去年の日付は年月日', () => {
    const newYear = new Date('2026-12-31T15:00:00.000Z') // 日本では 2027年1月1日 0:00
    expect(formatDate('2026-12-31T14:59:00.000Z', newYear)).toBe('2026年12月31日')
  })
})

describe('formatYearMonth', () => {
  it('DT-08 年と月を、日本の時刻で出す（プロフィールの「利用を始めた月」。#88）', () => {
    expect(formatYearMonth('2026-12-08T00:00:00.000Z')).toBe('2026年12月')
    // 世界標準時では11月30日だが、日本では12月1日
    expect(formatYearMonth('2026-11-30T15:00:00.000Z')).toBe('2026年12月')
    expect(formatYearMonth('2026-11-30T14:59:59.999Z')).toBe('2026年11月')
  })
})
