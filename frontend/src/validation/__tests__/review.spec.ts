// レビューの入力のチェック（docs/テスト設計/04_画面のロジック.md VR-01〜06。根拠：画面設計 13章、機能定義書 02 4.1）
import { describe, expect, it } from 'vitest'
import { validateReview, type ReviewForm } from '../review'

const valid: ReviewForm = { bookTitle: '星の王子さま', author: '', status: 'READING', rating: 4, body: '面白かった' }
const check = (over: Partial<ReviewForm>) => validateReview({ ...valid, ...over })

describe('validateReview', () => {
  it('VR-01 そろっていれば問題なし（著者は空でもよい）', () => {
    expect(validateReview(valid)).toEqual({})
  })

  it('VR-02 書籍名：空・空白だけは「入力してください」。100文字まで、101文字はエラー', () => {
    expect(check({ bookTitle: '' }).bookTitle).toBe('書籍名を入力してください')
    expect(check({ bookTitle: ' 　\n' }).bookTitle).toBe('書籍名を入力してください')
    expect(check({ bookTitle: 'あ'.repeat(100) }).bookTitle).toBeUndefined()
    expect(check({ bookTitle: 'あ'.repeat(101) }).bookTitle).toBe('書籍名は100文字以内で入力してください')
    // 前後の空白は数えない
    expect(check({ bookTitle: ` ${'あ'.repeat(100)} ` }).bookTitle).toBeUndefined()
  })

  it('VR-03 著者：50文字まで、51文字はエラー', () => {
    expect(check({ author: 'あ'.repeat(50) }).author).toBeUndefined()
    expect(check({ author: 'あ'.repeat(51) }).author).toBe('著者は50文字以内で入力してください')
  })

  it('VR-04 ステータスと星評価：選んでいなければエラー', () => {
    expect(check({ status: '' }).status).toBe('ステータスを選んでください')
    expect(check({ status: 'FINISHED' }).status).toBeUndefined()
    expect(check({ rating: 0 }).rating).toBe('星評価を選んでください')
    expect(check({ rating: 6 }).rating).toBe('星評価を選んでください')
    expect(check({ rating: 1 }).rating).toBeUndefined()
    expect(check({ rating: 5 }).rating).toBeUndefined()
  })

  it('VR-05 感想：空はエラー。1000文字まで、1001文字は今の文字数を添える', () => {
    expect(check({ body: '\n \n' }).body).toBe('感想を入力してください')
    expect(check({ body: 'あ'.repeat(1000) }).body).toBeUndefined()
    expect(check({ body: 'あ'.repeat(1001) }).body).toBe('感想は1000文字以内にしてください（今は1001文字）')
  })

  it('VR-06 絵文字は1文字として数える（サーバーと同じ）', () => {
    expect(check({ bookTitle: '😀'.repeat(100) }).bookTitle).toBeUndefined()
    expect(check({ body: '👍'.repeat(1001) }).body).toBe('感想は1000文字以内にしてください（今は1001文字）')
  })
})
