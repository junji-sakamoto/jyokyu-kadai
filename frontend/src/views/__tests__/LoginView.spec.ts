// S-1 ログイン画面（docs/テスト設計/05_画面の部品.md LV-01〜08）
import { render, screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import * as authApi from '@/api/auth'
import { ApiError } from '@/api/client'
import { useAuthStore } from '@/stores/auth'
import LoginView from '../LoginView.vue'

vi.mock('@/api/auth')

const user = { id: '1', username: 'yamada', displayName: 'yamada', email: 'yamada@example.com' }

async function setup(path = '/login') {
  const pinia = createPinia()
  setActivePinia(pinia)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: { template: '<p>タイムライン</p>' } },
      { path: '/reviews/:id', component: { template: '<p>詳細</p>' } },
      { path: '/login', name: 'login', component: LoginView },
      { path: '/signup', component: { template: '<p>新規登録</p>' } },
    ],
  })
  await router.push(path)
  await router.isReady()
  render(LoginView, { global: { plugins: [pinia, router] } })
  return { router, user: userEvent.setup() }
}

const button = () => screen.getByRole('button', { name: 'ログイン' })

describe('LoginView', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it('LV-01 開くと、メールアドレスの欄が選ばれている', async () => {
    await setup()
    await waitFor(() => expect(screen.getByLabelText('メールアドレス')).toHaveFocus())
  })

  it('LV-02 空のまま押すと「入力してください」。サーバーには送らない', async () => {
    const { user: u } = await setup()
    await u.click(button())
    expect(screen.getByRole('alert')).toHaveTextContent('メールアドレスとパスワードを入力してください')
    expect(authApi.login).not.toHaveBeenCalled()
  })

  it('LV-03 ログインできたら、タイムラインへ移る（メールの前後の空白は取って送る）', async () => {
    vi.mocked(authApi.login).mockResolvedValue(user)
    const { router, user: u } = await setup()
    await u.type(screen.getByLabelText('メールアドレス'), ' yamada@example.com ')
    await u.type(screen.getByLabelText('パスワード'), 'password123')
    await u.click(button())
    expect(authApi.login).toHaveBeenCalledWith({ email: 'yamada@example.com', password: 'password123' })
    expect(router.currentRoute.value.fullPath).toBe('/')
  })

  it('LV-03 戻り先があれば、ログインのあとにそこへ移る', async () => {
    vi.mocked(authApi.login).mockResolvedValue(user)
    const { router, user: u } = await setup('/login?redirect=/reviews/3')
    await u.type(screen.getByLabelText('メールアドレス'), 'a@example.com')
    await u.type(screen.getByLabelText('パスワード'), 'password123')
    await u.click(button())
    expect(router.currentRoute.value.fullPath).toBe('/reviews/3')
  })

  it('LV-04 まちがいなら文言を出し、パスワードの欄を空にする', async () => {
    vi.mocked(authApi.login).mockRejectedValue(
      new ApiError({ status: 401, code: 'LOGIN_FAILED', detail: 'メールアドレスまたはパスワードが違います' }),
    )
    const { user: u } = await setup()
    await u.type(screen.getByLabelText('メールアドレス'), 'a@example.com')
    await u.type(screen.getByLabelText('パスワード'), 'wrong-pass')
    await u.click(button())
    expect(screen.getByRole('alert')).toHaveTextContent('メールアドレスまたはパスワードが違います')
    expect(screen.getByLabelText('パスワード')).toHaveValue('')
    expect(screen.getByLabelText('メールアドレス')).toHaveValue('a@example.com')
  })

  it('LV-05 つながらないときは、その文言を出す。思いがけないエラーにも文言を出す', async () => {
    vi.mocked(authApi.login).mockRejectedValueOnce(
      new ApiError({ status: 0, code: 'NETWORK', detail: 'サーバーにつながりません。時間をおいて、もう一度お試しください' }),
    )
    const { user: u } = await setup()
    await u.type(screen.getByLabelText('メールアドレス'), 'a@example.com')
    await u.type(screen.getByLabelText('パスワード'), 'password123')
    await u.click(button())
    expect(screen.getByRole('alert')).toHaveTextContent('サーバーにつながりません')

    vi.mocked(authApi.login).mockRejectedValueOnce(new Error('x'))
    await u.type(screen.getByLabelText('パスワード'), 'password123')
    await u.click(button())
    expect(screen.getByRole('alert')).toHaveTextContent('処理できませんでした。もう一度お試しください')
  })

  it('LV-06 送っているあいだは、ボタンを押せない', async () => {
    let finish: (value: typeof user) => void = () => {}
    vi.mocked(authApi.login).mockReturnValue(new Promise((resolve) => (finish = resolve)))
    const { user: u } = await setup()
    await u.type(screen.getByLabelText('メールアドレス'), 'a@example.com')
    await u.type(screen.getByLabelText('パスワード'), 'password123')
    await u.click(button())
    expect(button()).toBeDisabled()
    finish(user)
  })

  it('LV-07 期限切れで来たときは「ログインの期限が切れました…」を出す', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    useAuthStore().markSessionExpired()
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/login', component: LoginView }, { path: '/signup', component: {} }] })
    await router.push('/login')
    render(LoginView, { global: { plugins: [pinia, router] } })
    expect(screen.getByRole('status')).toHaveTextContent('ログインの期限が切れました。もう一度ログインしてください')
  })

  it('LV-08 「新規登録」へのリンクがある', async () => {
    await setup()
    expect(screen.getByRole('link', { name: '新規登録' })).toHaveAttribute('href', '/signup')
  })
})
