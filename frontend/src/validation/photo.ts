/**
 * 写真の入力チェック（docs/機能定義書/05_写真.md 4.2、docs/画面設計.md 13章）。
 * 画面では、ブラウザの知らせる種類（File.type）と大きさだけを確かめ、すぐ知らせる。
 * ファイルの中身（先頭のバイト）で確かめるのはサーバー（backend/src/photos/photo-type.ts）
 */

/** 受け付ける種類（ファイルを選ぶ画面の accept にも使う） */
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const

/** 5MB（5,242,880 バイト）まで。サーバーの上限と同じ */
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024

export const PHOTO_TYPE_MESSAGE = '写真は JPEG、PNG、WebP のどれかにしてください'
export const PHOTO_SIZE_MESSAGE = '写真は5MBまでです'

/** 問題があれば文言、なければ null。形式の誤りを先に出す */
export function validatePhoto(file: Pick<File, 'type' | 'size'>): string | null {
  if (!(PHOTO_TYPES as readonly string[]).includes(file.type)) return PHOTO_TYPE_MESSAGE
  if (file.size > PHOTO_MAX_BYTES) return PHOTO_SIZE_MESSAGE
  return null
}
