// ログイン中のユーザーのストア（docs/テスト設計/04_画面のロジック.md ST-01〜07）
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '@/api/auth'
import { ApiError } from '@/api/client'
import { useAuthStore } from '../auth'

vi.mock('@/api/auth')

const user = { id: '1', username: 'yamada', displayName: 'yamada', email: 'yamada@example.com' }
const apiError = (status: number, code: string) => new ApiError({ status, code, detail: code })

describe('useAuthStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
  })

  it('ST-01 はじめに me でログイン中のユーザーを知る。2回目からはサーバーに聞かない', async () => {
    vi.mocked(authApi.fetchMe).mockResolvedValue(user)
    const auth = useAuthStore()
    await auth.ensureLoaded()
    await auth.ensureLoaded()
    expect(auth.user).toEqual(user)
    expect(auth.loaded).toBe(true)
    expect(authApi.fetchMe).toHaveBeenCalledTimes(1)
  })

  it.each([
    [401, 'AUTH_REQUIRED'],
    [0, 'NETWORK'],
  ])('ST-02 me が %i %s のときは「ログインしていない」', async (status, code) => {
    vi.mocked(authApi.fetchMe).mockRejectedValue(apiError(status, code))
    const auth = useAuthStore()
    await auth.ensureLoaded()
    expect(auth.user).toBeNull()
    expect(auth.loaded).toBe(true)
  })

  it('ST-03 me のそれ以外のエラー（500、思いがけないもの）は投げる', async () => {
    vi.mocked(authApi.fetchMe).mockRejectedValue(apiError(500, 'INTERNAL_ERROR'))
    await expect(useAuthStore().ensureLoaded()).rejects.toBeInstanceOf(ApiError)
    vi.mocked(authApi.fetchMe).mockRejectedValue(new Error('x'))
    setActivePinia(createPinia())
    await expect(useAuthStore().ensureLoaded()).rejects.toThrow('x')
  })

  it('ST-04 ログイン・登録すると user が入り、期限切れの印は消える', async () => {
    vi.mocked(authApi.login).mockResolvedValue(user)
    vi.mocked(authApi.register).mockResolvedValue({ ...user, id: '2' })
    const auth = useAuthStore()
    auth.markSessionExpired()
    await auth.login({ email: 'a', password: 'b' })
    expect(auth.user).toEqual(user)
    expect(auth.sessionExpired).toBe(false)
    auth.markSessionExpired()
    await auth.register({ email: 'a', password: 'b', username: 'c' })
    expect(auth.user?.id).toBe('2')
    expect(auth.sessionExpired).toBe(false)
  })

  it('ST-05 ログアウトすると、サーバーが失敗しても user を空にする', async () => {
    vi.mocked(authApi.login).mockResolvedValue(user)
    vi.mocked(authApi.logout).mockRejectedValue(apiError(0, 'NETWORK'))
    const auth = useAuthStore()
    await auth.login({ email: 'a', password: 'b' })
    await auth.logout()
    expect(auth.user).toBeNull()
  })

  it('ST-06 期限切れを知らされると、user を空にし、期限切れの印を立てる', async () => {
    vi.mocked(authApi.login).mockResolvedValue(user)
    const auth = useAuthStore()
    await auth.login({ email: 'a', password: 'b' })
    auth.markSessionExpired()
    expect(auth.user).toBeNull()
    expect(auth.sessionExpired).toBe(true)
  })
  it('ST-07 プロフィールを編集したら、表示名だけを書きかえる。ログインしていなければ何もしない（#88）', async () => {
    vi.mocked(authApi.login).mockResolvedValue(user)
    const auth = useAuthStore()
    auth.setDisplayName('山田太郎')
    expect(auth.user).toBeNull()
    await auth.login({ email: 'a', password: 'b' })
    auth.setDisplayName('山田太郎')
    expect(auth.user).toEqual({ ...user, displayName: '山田太郎' })
  })

})
