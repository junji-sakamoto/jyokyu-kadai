import { countChars } from '@/utils/text'

/** 返信の文字数の上限（docs/機能定義書/04_返信.md 4.1） */
export const REPLY_MAX = 280
/** 残りがこれ以下になったら色を変える（docs/画面設計.md 8章） */
export const REPLY_WARN = 20

/**
 * 返信を送れない理由（なければ空）。前後の空白と改行は数えない（サーバーと同じ。docs/画面設計.md 13章）
 */
export function replyError(body: string): string {
  const length = countChars(body)
  if (length === 0) return '返信を入力してください'
  if (length > REPLY_MAX) return `${REPLY_MAX}文字以内にしてください（今は${length}文字）`
  return ''
}
