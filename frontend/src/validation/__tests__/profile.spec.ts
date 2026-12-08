// プロフィールの入力のチェック（docs/テスト設計/04_画面のロジック.md VU-01〜03。docs/画面設計.md 13章）
import { describe, expect, it } from 'vitest'
import { validateProfile } from '../profile'

describe('validation/profile', () => {
  it('VU-01 表示名が空・空白だけなら「表示名を入力してください」', () => {
    expect(validateProfile({ displayName: '', bio: '' })).toEqual({ displayName: '表示名を入力してください' })
    expect(validateProfile({ displayName: ' 　\n', bio: '' })).toEqual({ displayName: '表示名を入力してください' })
  })

  it('VU-02 表示名は50文字まで（絵文字も1文字。前後の空白は数えない）', () => {
    expect(validateProfile({ displayName: '📚'.repeat(50), bio: '' })).toEqual({})
    expect(validateProfile({ displayName: ` ${'あ'.repeat(50)} `, bio: '' })).toEqual({})
    expect(validateProfile({ displayName: 'あ'.repeat(51), bio: '' })).toEqual({ displayName: '表示名は50文字以内で入力してください' })
  })

  it('VU-03 自己紹介は空でもよく、160文字まで（途中の改行も1文字）。両方の誤りを一度に返す', () => {
    expect(validateProfile({ displayName: '山田', bio: '' })).toEqual({})
    expect(validateProfile({ displayName: '山田', bio: `${'あ'.repeat(159)}\n` })).toEqual({})
    expect(validateProfile({ displayName: '山田', bio: `${'あ'.repeat(80)}\n${'い'.repeat(79)}` })).toEqual({})
    expect(validateProfile({ displayName: '', bio: '📚'.repeat(161) })).toEqual({
      displayName: '表示名を入力してください',
      bio: '自己紹介は160文字以内で入力してください',
    })
  })
})
