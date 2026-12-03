import { countChars } from '@/utils/text'

/**
 * ログインと新規登録の入力のチェック（docs/画面設計.md 13章）。
 * 文言はサーバー（backend/src/auth/dto）と同じ。画面で先に確かめて、すぐ知らせる。最後に守るのはサーバー。
 */

export interface LoginForm {
  email: string
  password: string
}

export interface SignupForm {
  email: string
  password: string
  confirm: string
  username: string
}

/** 項目ごとのエラーの文言（問題のない項目は入らない）。並び順は、画面の欄の並びと同じ */
export type SignupErrors = Partial<Record<keyof SignupForm, string>>

const EMAIL_MAX = 255
const PASSWORD_MIN = 8
const PASSWORD_MAX = 72
const USERNAME_MAX = 20
/** ほどほどのメールアドレスの形（くわしい確かめはサーバーが行う） */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
/** 半角の英数字と記号だけ（空白と全角は使えない） */
const PASSWORD_PATTERN = /^[\x21-\x7e]+$/
const USERNAME_PATTERN = /^[A-Za-z0-9_]+$/

/** @ID の先頭の @ と、前後の空白を取る（サーバーと同じ） */
export function normalizeUsername(value: string): string {
  return value.trim().replace(/^@/, '')
}

/** ログイン：問題があれば文言、なければ空の文字 */
export function validateLogin(form: LoginForm): string {
  if (form.email.trim() === '' || form.password === '') return 'メールアドレスとパスワードを入力してください'
  return ''
}

/** 新規登録：すべての項目を確かめ、問題のある項目の文言を返す */
export function validateSignup(form: SignupForm): SignupErrors {
  const errors: SignupErrors = {}

  const email = form.email.trim()
  if (email === '') errors.email = 'メールアドレスを入力してください'
  else if (email.length > EMAIL_MAX || !EMAIL_PATTERN.test(email)) errors.email = 'メールアドレスの形式が正しくありません'

  const length = Array.from(form.password).length
  if (length < PASSWORD_MIN || length > PASSWORD_MAX)
    errors.password = 'パスワードは8文字以上、72文字以内で入力してください'
  else if (!PASSWORD_PATTERN.test(form.password)) errors.password = 'パスワードには半角の英数字と記号だけが使えます'

  if (form.confirm !== form.password) errors.confirm = 'パスワードが一致しません'

  const username = normalizeUsername(form.username)
  if (username === '') errors.username = 'ユーザー名を入力してください'
  else if (countChars(username) > USERNAME_MAX) errors.username = 'ユーザー名は20文字以内で入力してください'
  else if (!USERNAME_PATTERN.test(username)) errors.username = 'ユーザー名には半角英数字と _ だけが使えます'

  return errors
}
