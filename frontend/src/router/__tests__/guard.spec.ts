// ルーターのガード（docs/テスト設計/04_画面のロジック.md RG-01〜03）
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '@/api/auth'
import { ApiError } from '@/api/client'
import { authGuard } from '../index'

vi.mock('@/api/auth')

const user = { id: '1', username: 'yamada', displayName: 'yamada', email: 'yamada@example.com' }
const route = (fullPath: string, guestOnly = false) => ({ fullPath, meta: { guestOnly } })

describe('authGuard', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
  })

  describe('ログインしていないとき', () => {
    beforeEach(() => {
      vi.mocked(authApi.fetchMe).mockRejectedValue(new ApiError({ status: 401, code: 'AUTH_REQUIRED', detail: '' }))
    })

    it('RG-01 ログイン画面へ移し、開こうとしていた画面を覚える', async () => {
      expect(await authGuard(route('/?tab=following'))).toEqual({ name: 'login', query: { redirect: '/?tab=following' } })
    })

    it('RG-01 タイムライン（/）なら、戻り先は付けない', async () => {
      expect(await authGuard(route('/'))).toEqual({ name: 'login' })
    })

    it('RG-03 ログイン・新規登録画面は開ける', async () => {
      expect(await authGuard(route('/signup', true))).toBe(true)
    })
  })

  describe('ログインしているとき', () => {
    beforeEach(() => {
      vi.mocked(authApi.fetchMe).mockResolvedValue(user)
    })

    it('RG-02 ログイン・新規登録画面を開くと、タイムラインへ', async () => {
      expect(await authGuard(route('/login', true))).toEqual({ name: 'home' })
    })

    it('RG-02 ほかの画面は、そのまま開ける', async () => {
      expect(await authGuard(route('/'))).toBe(true)
    })
  })

  it('サーバーのエラーでログインしているか分からないときは、ログインしていないものとして進める', async () => {
    vi.mocked(authApi.fetchMe).mockRejectedValue(new ApiError({ status: 500, code: 'INTERNAL_ERROR', detail: '' }))
    expect(await authGuard(route('/'))).toEqual({ name: 'login' })
  })
})
