// ログインの窓口を、正しいメソッドとパスで呼ぶか（docs/機能定義書/01_新規登録とログイン.md 7章）
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchMe, login, logout, register } from '../auth'
import { apiRequest } from '../client'

vi.mock('../client', () => ({ apiRequest: vi.fn<typeof apiRequest>() }))

describe('api/auth', () => {
  beforeEach(() => {
    vi.mocked(apiRequest).mockReset().mockResolvedValue(undefined)
  })

  it('新規登録は POST /auth/register（パスワード〈確認〉は送らない）', async () => {
    await register({ email: 'a@example.com', password: 'password123', username: 'a' })
    expect(apiRequest).toHaveBeenCalledWith('POST', '/auth/register', { email: 'a@example.com', password: 'password123', username: 'a' })
  })

  it('ログインは POST /auth/login', async () => {
    await login({ email: 'a@example.com', password: 'password123' })
    expect(apiRequest).toHaveBeenCalledWith('POST', '/auth/login', { email: 'a@example.com', password: 'password123' })
  })

  it('ログアウトは POST /auth/logout（本文なし）', async () => {
    await logout()
    expect(apiRequest).toHaveBeenCalledWith('POST', '/auth/logout')
  })

  it('ログイン中のユーザーは GET /auth/me', async () => {
    await fetchMe()
    expect(apiRequest).toHaveBeenCalledWith('GET', '/auth/me')
  })
})
