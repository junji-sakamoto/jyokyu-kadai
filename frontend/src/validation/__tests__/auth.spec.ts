// ログインと新規登録の入力のチェック（docs/テスト設計/04_画面のロジック.md VA-01〜08。根拠：画面設計 13章）
import { describe, expect, it } from 'vitest'
import { normalizeUsername, validateLogin, validateSignup, type SignupForm } from '../auth'

const valid: SignupForm = { email: 'yamada@example.com', password: 'password123', confirm: 'password123', username: 'yamada_taro' }
const signup = (over: Partial<SignupForm>) => validateSignup({ ...valid, ...over })

describe('validateLogin', () => {
  it.each([
    { email: '', password: 'x' },
    { email: '   ', password: 'x' },
    { email: 'a@example.com', password: '' },
  ])('VA-01 どちらかが空なら「入力してください」（%o）', (form) => {
    expect(validateLogin(form)).toBe('メールアドレスとパスワードを入力してください')
  })

  it('VA-01 両方あれば問題なし（形は確かめない）', () => {
    expect(validateLogin({ email: 'abc', password: 'x' })).toBe('')
  })
})

describe('validateSignup', () => {
  it('VA-02 メールが空、形でない、256文字以上', () => {
    expect(signup({ email: ' ' }).email).toBe('メールアドレスを入力してください')
    expect(signup({ email: 'abc' }).email).toBe('メールアドレスの形式が正しくありません')
    expect(signup({ email: `${'a'.repeat(244)}@example.com` }).email).toBe('メールアドレスの形式が正しくありません')
    expect(signup({ email: `${'a'.repeat(243)}@example.com` }).email).toBeUndefined()
  })

  it.each([
    [7, true],
    [8, false],
    [72, false],
    [73, true],
  ])('VA-03 パスワード %i 文字は、断る=%s', (length, rejected) => {
    const password = 'a'.repeat(length)
    expect(Boolean(signup({ password, confirm: password }).password)).toBe(rejected)
  })

  it.each(['パスワード12345', 'pass word1'])('VA-04 全角や空白を含むパスワード（%s）は断る', (password) => {
    expect(signup({ password, confirm: password }).password).toBe('パスワードには半角の英数字と記号だけが使えます')
  })

  it('VA-05 パスワード（確認）が違うと「一致しません」', () => {
    expect(signup({ confirm: 'password124' }).confirm).toBe('パスワードが一致しません')
  })

  it('VA-06 @ID は20文字で通り、21文字で断る。使えない文字、空も断る。先頭の @ は取ってから確かめる', () => {
    expect(signup({ username: 'a'.repeat(20) }).username).toBeUndefined()
    expect(signup({ username: 'a'.repeat(21) }).username).toBe('ユーザー名は20文字以内で入力してください')
    expect(signup({ username: 'やまだ' }).username).toBe('ユーザー名には半角英数字と _ だけが使えます')
    expect(signup({ username: ' ' }).username).toBe('ユーザー名を入力してください')
    expect(signup({ username: '@' }).username).toBe('ユーザー名を入力してください')
    expect(signup({ username: '@yamada' }).username).toBeUndefined()
  })

  it('VA-07 いくつかの項目に問題があれば、すべての項目のエラーを返す', () => {
    expect(Object.keys(validateSignup({ email: '', password: 'x', confirm: 'y', username: '' }))).toEqual([
      'email',
      'password',
      'confirm',
      'username',
    ])
  })

  it('VA-08 全部正しければエラーなし', () => {
    expect(validateSignup(valid)).toEqual({})
  })
})

describe('normalizeUsername', () => {
  it('先頭の @ と前後の空白を取る', () => {
    expect(normalizeUsername(' @Yamada ')).toBe('Yamada')
  })
})
