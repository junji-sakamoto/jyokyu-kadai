// 返信の入力のチェック（docs/テスト設計/04_画面のロジック.md VP-01〜03。docs/画面設計.md 13章）
import { describe, expect, it } from 'vitest'
import { replyError } from '../reply'

describe('validation/reply', () => {
  it('VP-01 空・空白と改行だけは「返信を入力してください」', () => {
    expect(replyError('')).toBe('返信を入力してください')
    expect(replyError(' \n　\n ')).toBe('返信を入力してください')
  })

  it('VP-02 280文字は通り、281文字は今の文字数を添えて断る。前後の空白は数えない', () => {
    expect(replyError('あ'.repeat(280))).toBe('')
    expect(replyError(`  ${'あ'.repeat(280)}\n`)).toBe('')
    expect(replyError('あ'.repeat(281))).toBe('280文字以内にしてください（今は281文字）')
    expect(replyError('1行目\n2行目')).toBe('')
  })

  it('VP-03 絵文字も1文字として数える（サーバーと同じ）', () => {
    expect(replyError('👍'.repeat(280))).toBe('')
    expect(replyError('👍'.repeat(281))).toBe('280文字以内にしてください（今は281文字）')
  })
})
