// プロフィールと本棚の窓口を、正しいメソッドとパスで呼ぶか（docs/テスト設計/04_画面のロジック.md UA-01〜03。docs/機能定義書/06_プロフィール・本棚・フォロー.md 7章）
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { apiRequest } from '../client'
import { fetchProfile, fetchShelf, updateProfile } from '../users'

vi.mock('../client', () => ({ apiRequest: vi.fn<typeof apiRequest>() }))

describe('api/users', () => {
  beforeEach(() => {
    vi.mocked(apiRequest).mockReset()
    vi.mocked(apiRequest).mockResolvedValue({})
  })

  it('UA-01 プロフィールは GET /users/{@ID}。@ID は URL で使えない文字も壊さない', async () => {
    await fetchProfile('yamada')
    expect(apiRequest).toHaveBeenCalledWith('GET', '/users/yamada')
    await fetchProfile('a/b')
    expect(apiRequest).toHaveBeenLastCalledWith('GET', '/users/a%2Fb')
  })

  it('UA-02 本棚は GET /users/{@ID}/reviews?shelf=…。続きの印があれば cursor に入れる', async () => {
    await fetchShelf('yamada', 'reading')
    expect(apiRequest).toHaveBeenCalledWith('GET', '/users/yamada/reviews?shelf=reading')
    await fetchShelf('yamada', 'finished', 'a+b/c=')
    expect(apiRequest).toHaveBeenLastCalledWith('GET', '/users/yamada/reviews?shelf=finished&cursor=a%2Bb%2Fc%3D')
    await fetchShelf('yamada', 'finished', null)
    expect(apiRequest).toHaveBeenLastCalledWith('GET', '/users/yamada/reviews?shelf=finished')
  })

  it('UA-03 編集は PATCH /me/profile に、表示名と自己紹介を送る', async () => {
    await updateProfile({ displayName: '山田太郎', bio: '' })
    expect(apiRequest).toHaveBeenCalledWith('PATCH', '/me/profile', { displayName: '山田太郎', bio: '' })
  })
})
