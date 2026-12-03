// ログイン後の戻り先（docs/テスト設計/04_画面のロジック.md RG-04）
import { describe, expect, it } from 'vitest'
import { safeRedirect } from '../redirect'

describe('safeRedirect', () => {
  it('RG-04 アプリの中の URL はそのまま使う', () => {
    expect(safeRedirect('/reviews/1')).toBe('/reviews/1')
    expect(safeRedirect('/?tab=following')).toBe('/?tab=following')
  })

  it.each(['//evil.example', '/\\evil.example', 'https://evil.example', '', undefined, ['/a']])(
    'RG-04 ほかのサイトへ飛ばせる値や、文字でない値（%s）は / にする',
    (value) => {
      expect(safeRedirect(value)).toBe('/')
    },
  )
})
