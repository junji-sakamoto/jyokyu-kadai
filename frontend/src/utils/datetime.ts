/**
 * 日時の出し方（docs/画面設計.md 7章「レビューの表示」）。
 * サーバーは世界標準時（UTC）の ISO 8601 で返すので、日本の時刻に直して出す（データ設計 2.1）。
 * パソコンの時刻の設定（時差）にかかわらず同じに出るように、Intl で Asia/Tokyo を指定する。
 */

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

const FORMAT = new Intl.DateTimeFormat('ja-JP', {
  timeZone: 'Asia/Tokyo',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  hourCycle: 'h23',
})

interface Parts {
  year: number
  month: number
  day: number
  hour: number
  minute: number
}

/** 日本の時刻での年、月、日、時、分 */
function partsOf(date: Date): Parts {
  const parts = Object.fromEntries(FORMAT.formatToParts(date).map((p) => [p.type, p.value]))
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
  }
}

/** 年月日（例：2026年12月3日） */
export function formatFullDate(iso: string): string {
  const p = partsOf(new Date(iso))
  return `${p.year}年${p.month}月${p.day}日`
}

/** 年と月（例：2026年12月）。プロフィールの「利用を始めた月」に使う（docs/画面設計.md 9章。#88） */
export function formatYearMonth(iso: string): string {
  const p = partsOf(new Date(iso))
  return `${p.year}年${p.month}月`
}

/** 今年なら月日（12月1日）、去年より前なら年月日（2025年12月1日） */
export function formatDate(iso: string, now: Date = new Date()): string {
  const p = partsOf(new Date(iso))
  return p.year === partsOf(now).year ? `${p.month}月${p.day}日` : formatFullDate(iso)
}

/** 正確な日時（例：2026年12月3日 14:05）。マウスを重ねたときと、S-4 で出す */
export function formatDateTime(iso: string): string {
  const p = partsOf(new Date(iso))
  return `${formatFullDate(iso)} ${p.hour}:${String(p.minute).padStart(2, '0')}`
}

/**
 * 今からどれだけ前か（S-3 で出す）。
 * 1分未満は「たった今」、1時間未満は分、24時間未満は時間、それより前は日付（今年は月日、去年より前は年月日）。
 * パソコンの時計がずれていて、未来の日時になったときも「たった今」とする
 */
export function formatRelative(iso: string, now: Date = new Date()): string {
  const diff = now.getTime() - new Date(iso).getTime()
  if (diff < MINUTE) return 'たった今'
  if (diff < HOUR) return `${Math.floor(diff / MINUTE)}分前`
  if (diff < DAY) return `${Math.floor(diff / HOUR)}時間前`
  return formatDate(iso, now)
}
