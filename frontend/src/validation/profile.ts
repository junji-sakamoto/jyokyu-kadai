import { countChars } from '@/utils/text'

/** 表示名の文字数の上限（docs/機能定義書/06_プロフィール・本棚・フォロー.md 4.3） */
export const DISPLAY_NAME_MAX = 50
/** 自己紹介の文字数の上限（同上） */
export const BIO_MAX = 160
/** 自己紹介の残りがこれ以下になったら色を変える（返信と同じ） */
export const BIO_WARN = 20

export interface ProfileErrors {
  displayName?: string
  bio?: string
}

/**
 * プロフィールの入力のチェック（docs/画面設計.md 13章）。問題がなければ空のオブジェクト。
 * 前後の空白と改行は数えない（サーバーと同じ）
 */
export function validateProfile(input: { displayName: string; bio: string }): ProfileErrors {
  const errors: ProfileErrors = {}
  const nameLength = countChars(input.displayName)
  if (nameLength === 0) errors.displayName = '表示名を入力してください'
  else if (nameLength > DISPLAY_NAME_MAX) errors.displayName = `表示名は${DISPLAY_NAME_MAX}文字以内で入力してください`
  if (countChars(input.bio) > BIO_MAX) errors.bio = `自己紹介は${BIO_MAX}文字以内で入力してください`
  return errors
}
