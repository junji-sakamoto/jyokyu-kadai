/**
 * 文字数を数える（docs/機能一覧.md 3.2）。
 * - 全角と半角を区別せず、1文字を1と数える。絵文字も1文字（Array.from で数える。サーバーと同じ数え方）
 * - 前後の空白と改行は数えない
 */
export function countChars(text: string): number {
  return Array.from(text.trim()).length
}
