// 通信（docs/テスト設計/04_画面のロジック.md AP-01〜13。根拠：機能定義書 01 4.3、7.1）
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import { ApiError, apiRequest, setSessionExpiredHandler } from '../client'

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const problem = (status: number, code: string, extra: object = {}) => json(status, { status, code, detail: `${code}の文言`, ...extra })
const empty = (status: number) => new Response(null, { status })

describe('apiRequest', () => {
  let fetchMock: Mock<typeof fetch>
  let expired: Mock<() => void>

  beforeEach(() => {
    fetchMock = vi.fn<typeof fetch>()
    vi.stubGlobal('fetch', fetchMock)
    expired = vi.fn<() => void>()
    setSessionExpiredHandler(expired)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    setSessionExpiredHandler(null)
  })

  const calls = (path: string) => fetchMock.mock.calls.filter(([url]) => url === path).length

  it('AP-01 JSON を送り、JSON の返事を返す。Cookie を付けて送る（同じ送り元）', async () => {
    fetchMock.mockResolvedValue(json(200, { id: '1' }))
    await expect(apiRequest('POST', '/auth/login', { email: 'a' })).resolves.toEqual({ id: '1' })
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/login', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: '{"email":"a"}',
    })
  })

  it('AP-01 本文のない頼みには、Content-Type も本文も付けない', async () => {
    fetchMock.mockResolvedValue(json(200, {}))
    await apiRequest('GET', '/auth/me')
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/me', { method: 'GET', credentials: 'same-origin', headers: {}, body: undefined })
  })

  it('AP-02 204（中身なし）の返事は undefined を返す', async () => {
    fetchMock.mockResolvedValue(empty(204))
    await expect(apiRequest('POST', '/auth/logout')).resolves.toBeUndefined()
  })

  it('AP-03 エラーの返事は ProblemDetail を読んで ApiError にする', async () => {
    fetchMock.mockResolvedValue(problem(409, 'DUPLICATE', { errors: { email: ['重なり'] } }))
    const error = await apiRequest('POST', '/auth/register', {}).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 409, code: 'DUPLICATE', message: 'DUPLICATEの文言', errors: { email: ['重なり'] } })
  })

  it('AP-03 500 の errorId は、画面に出す文言に添える。errors がなければ空', async () => {
    fetchMock.mockResolvedValue(problem(500, 'INTERNAL_ERROR', { errorId: 'abc' }))
    const error = (await apiRequest('GET', '/x').catch((e: unknown) => e)) as ApiError
    expect(error.errors).toEqual({})
    expect(error.displayMessage).toBe('INTERNAL_ERRORの文言（エラー番号：abc）')
  })

  it('AP-04 ProblemDetail でないエラーの返事も ApiError（UNKNOWN）にする', async () => {
    fetchMock.mockResolvedValue(new Response('<html>Internal Server Error</html>', { status: 500 }))
    await expect(apiRequest('GET', '/x')).rejects.toMatchObject({ status: 500, code: 'UNKNOWN', message: '処理できませんでした。もう一度お試しください' })
  })

  it('AP-04 JSON でも code や detail がなければ UNKNOWN', async () => {
    fetchMock.mockResolvedValue(json(500, { message: 'x' }))
    await expect(apiRequest('GET', '/x')).rejects.toMatchObject({ code: 'UNKNOWN' })
  })

  it('AP-05 つながらないときは NETWORK', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
    const error = (await apiRequest('GET', '/x').catch((e: unknown) => e)) as ApiError
    expect(error).toMatchObject({ status: 0, code: 'NETWORK', message: 'サーバーにつながりません。時間をおいて、もう一度お試しください' })
    expect(error.displayMessage).toBe(error.message)
  })

  it.each([
    [502, ''],
    [503, '<html><body>503 Service Temporarily Unavailable</body></html>'],
    [504, 'Gateway Timeout'],
  ])('AP-13 取り次ぎが %i を ProblemDetail でない形で返したら、つながらないときと同じ NETWORK にする（#110）', async (status, text) => {
    fetchMock.mockResolvedValue(new Response(text, { status, headers: { 'Content-Type': 'text/plain' } }))
    const error = (await apiRequest('GET', '/x').catch((e: unknown) => e)) as ApiError
    expect(error).toMatchObject({ status, code: 'NETWORK', message: 'サーバーにつながりません。時間をおいて、もう一度お試しください' })
    expect(error.displayMessage).toBe(error.message)
  })

  it('AP-13 サーバー自身の 503（ProblemDetail）は、そのまま読む', async () => {
    fetchMock.mockResolvedValue(problem(503, 'SERVICE_UNAVAILABLE', { errorId: 'e1' }))
    await expect(apiRequest('GET', '/x')).rejects.toMatchObject({ status: 503, code: 'SERVICE_UNAVAILABLE', errorId: 'e1' })
  })

  it('AP-06 401 TOKEN_INVALID なら、1回だけ出し直して、同じ頼みを送り直す', async () => {
    fetchMock
      .mockResolvedValueOnce(problem(401, 'TOKEN_INVALID'))
      .mockResolvedValueOnce(empty(204)) // 出し直し
      .mockResolvedValueOnce(json(200, { id: '1' }))
    await expect(apiRequest('GET', '/auth/me')).resolves.toEqual({ id: '1' })
    expect(calls('/api/auth/refresh')).toBe(1)
    expect(calls('/api/auth/me')).toBe(2)
    expect(expired).not.toHaveBeenCalled()
  })

  it('AP-07 同時にいくつ 401 になっても、出し直しは1回', async () => {
    let refreshed = false
    fetchMock.mockImplementation(async (input) => {
      const url = String(input)
      if (url === '/api/auth/refresh') {
        refreshed = true
        return empty(204)
      }
      return refreshed ? json(200, { url }) : problem(401, 'TOKEN_INVALID')
    })
    const results = await Promise.all([apiRequest('GET', '/a'), apiRequest('GET', '/b'), apiRequest('GET', '/c')])
    expect(results).toEqual([{ url: '/api/a' }, { url: '/api/b' }, { url: '/api/c' }])
    expect(calls('/api/auth/refresh')).toBe(1)
  })

  it('AP-08 出し直しに失敗したら「期限切れ」を知らせ、元の頼みは TOKEN_INVALID で失敗する', async () => {
    fetchMock.mockResolvedValueOnce(problem(401, 'TOKEN_INVALID')).mockResolvedValueOnce(problem(401, 'TOKEN_INVALID'))
    await expect(apiRequest('GET', '/auth/me')).rejects.toMatchObject({ code: 'TOKEN_INVALID' })
    expect(expired).toHaveBeenCalledTimes(1)
  })

  it('AP-08 出し直しの頼みがつながらないときも「期限切れ」として扱う', async () => {
    fetchMock.mockResolvedValueOnce(problem(401, 'TOKEN_INVALID')).mockRejectedValueOnce(new TypeError('Failed'))
    await expect(apiRequest('GET', '/auth/me')).rejects.toMatchObject({ code: 'TOKEN_INVALID' })
    expect(expired).toHaveBeenCalledTimes(1)
  })

  it('AP-08 期限切れの処理が決まっていなくても、エラーを返す', async () => {
    setSessionExpiredHandler(null)
    fetchMock.mockResolvedValueOnce(problem(401, 'TOKEN_INVALID')).mockResolvedValueOnce(problem(401, 'TOKEN_INVALID'))
    await expect(apiRequest('GET', '/auth/me')).rejects.toMatchObject({ code: 'TOKEN_INVALID' })
  })

  it('AP-09 送り直しても、また 401 なら、もう出し直さない', async () => {
    fetchMock
      .mockResolvedValueOnce(problem(401, 'TOKEN_INVALID'))
      .mockResolvedValueOnce(empty(204))
      .mockResolvedValueOnce(problem(401, 'TOKEN_INVALID'))
    await expect(apiRequest('GET', '/auth/me')).rejects.toMatchObject({ code: 'TOKEN_INVALID' })
    expect(calls('/api/auth/refresh')).toBe(1)
  })

  it.each(['AUTH_REQUIRED', 'LOGIN_FAILED'])('AP-10 401 でも %s では出し直さない', async (code) => {
    fetchMock.mockResolvedValue(problem(401, code))
    await expect(apiRequest('GET', '/auth/me')).rejects.toMatchObject({ code })
    expect(calls('/api/auth/refresh')).toBe(0)
  })

  it('AP-12 FormData は JSON にせず、そのまま送る。Content-Type はブラウザに任せる（区切りの文字を入れるため）', async () => {
    fetchMock.mockResolvedValue(json(201, { id: '1' }))
    const form = new FormData()
    form.append('bookTitle', '本')
    await apiRequest('POST', '/reviews', form)
    expect(fetchMock).toHaveBeenCalledWith('/api/reviews', { method: 'POST', credentials: 'same-origin', headers: {}, body: form })
  })

  it('AP-12 FormData でも、期限切れなら出し直して同じものを送り直す', async () => {
    fetchMock
      .mockResolvedValueOnce(problem(401, 'TOKEN_INVALID'))
      .mockResolvedValueOnce(empty(204))
      .mockResolvedValueOnce(json(201, { id: '1' }))
    const form = new FormData()
    await expect(apiRequest('POST', '/reviews', form)).resolves.toEqual({ id: '1' })
    expect(fetchMock.mock.calls[2]?.[1]?.body).toBe(form)
  })

  it.each(['/auth/login', '/auth/register', '/auth/refresh'])('AP-11 %s 自身では出し直さない', async (path) => {
    fetchMock.mockResolvedValue(problem(401, 'TOKEN_INVALID'))
    await expect(apiRequest('POST', path, {})).rejects.toMatchObject({ code: 'TOKEN_INVALID' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(expired).not.toHaveBeenCalled()
  })
})
