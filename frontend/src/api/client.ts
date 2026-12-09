/**
 * サーバーとの通信を1か所にまとめる（非機能要件 7章。部品の中に fetch を直接書かない）。
 * - 窓口は /api で始まる。開発中は Vite が、AWS では CloudFront がサーバーへ取り次ぐ（同じ送り元なので CORS は要らない）
 * - ログインのトークンは HttpOnly の Cookie なので、画面からは読まない。ブラウザが自動で付けて送る
 * - エラーは ProblemDetail を読んで ApiError にする（docs/機能定義書/01_新規登録とログイン.md 7.1）
 * - アクセストークンの期限切れ（401 TOKEN_INVALID）なら、トークンを1回だけ出し直して、同じ頼みを送り直す（同 4.3）
 */

/** サーバーが返すエラーの形（ProblemDetail と code） */
export interface ProblemDetail {
  status: number
  code: string
  detail: string
  errors?: Record<string, string[]>
  errorId?: string
}

/** 通信のエラー。code で原因を見分ける（サーバーの code のほか、NETWORK と UNKNOWN） */
export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly errors: Record<string, string[]>
  readonly errorId?: string

  constructor(problem: ProblemDetail) {
    super(problem.detail)
    this.name = 'ApiError'
    this.status = problem.status
    this.code = problem.code
    this.errors = problem.errors ?? {}
    this.errorId = problem.errorId
  }

  /** 画面に出す文言。500・503 にはエラー番号を添える（サーバーのログと照らし合わせるため） */
  get displayMessage(): string {
    return this.errorId ? `${this.message}（エラー番号：${this.errorId}）` : this.message
  }
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

/** 自分では出し直さない窓口（ログインの前に使うもの、出し直しそのもの） */
const NO_REFRESH_PATHS = new Set(['/auth/login', '/auth/register', '/auth/refresh'])

let refreshing: Promise<boolean> | null = null
let onSessionExpired: (() => void) | null = null

/** トークンの出し直しもできなかったとき（ログインの期限切れ）に呼ぶ処理を決める（main.ts で決める） */
export function setSessionExpiredHandler(handler: (() => void) | null): void {
  onSessionExpired = handler
}

/** サーバーの窓口を呼ぶ。path は /api のあと（例：'/auth/me'） */
export async function apiRequest<T>(method: Method, path: string, body?: unknown): Promise<T> {
  const response = await send(method, path, body)
  if (response.ok) return readBody<T>(response)

  const error = await toApiError(response)
  if (error.status === 401 && error.code === 'TOKEN_INVALID' && !NO_REFRESH_PATHS.has(path)) {
    if (await refreshOnce()) {
      // 出し直せたら、同じ頼みをもう一度だけ送る（また 401 でも、くり返さない）
      const retried = await send(method, path, body)
      if (retried.ok) return readBody<T>(retried)
      throw await toApiError(retried)
    }
    onSessionExpired?.()
  }
  throw error
}

/** 出し直しは1回だけ。同時にいくつ 401 になっても、同じ出し直しを待つ（リフレッシュトークンは1回しか使えないため） */
function refreshOnce(): Promise<boolean> {
  refreshing ??= fetch('/api/auth/refresh', { method: 'POST', credentials: 'same-origin' })
    .then((response) => response.ok)
    .catch(() => false)
    .finally(() => {
      refreshing = null
    })
  return refreshing
}

async function send(method: Method, path: string, body: unknown): Promise<Response> {
  // FormData（multipart/form-data。レビューの投稿と修正）は、そのまま送る。
  // Content-Type は、区切りの文字（boundary）を入れてブラウザが付けるので、ここでは付けない（#49）
  const isForm = body instanceof FormData
  try {
    return await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      headers: body === undefined || isForm ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    })
  } catch {
    throw new ApiError({ status: 0, code: 'NETWORK', detail: NETWORK_MESSAGE })
  }
}

const NETWORK_MESSAGE = 'サーバーにつながりません。時間をおいて、もう一度お試しください'

/**
 * 途中の取り次ぎが「サーバーに届かない」ときに返す状態（#110）。
 * 手元では Vite の中継が 502、AWS ではタスクが動いていないと ALB が 503 を、ProblemDetail でない形で返す
 */
const GATEWAY_STATUSES = [502, 503, 504]

async function readBody<T>(response: Response): Promise<T> {
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

async function toApiError(response: Response): Promise<ApiError> {
  try {
    const problem = (await response.json()) as Partial<ProblemDetail>
    if (typeof problem.code === 'string' && typeof problem.detail === 'string') {
      return new ApiError({ ...problem, status: response.status, code: problem.code, detail: problem.detail })
    }
  } catch {
    // ProblemDetail でない返事（取り次ぎのエラーの HTML など）は、下でまとめて扱う
  }
  // サーバー自身の 503（写真を保存できない）は ProblemDetail なので、上で返している
  if (GATEWAY_STATUSES.includes(response.status)) {
    return new ApiError({ status: response.status, code: 'NETWORK', detail: NETWORK_MESSAGE })
  }
  return new ApiError({
    status: response.status,
    code: 'UNKNOWN',
    detail: '処理できませんでした。もう一度お試しください',
  })
}
