// S-2 新規登録画面（docs/テスト設計/05_画面の部品.md SV-01〜08）
import { render, screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import * as authApi from '@/api/auth'
import { ApiError } from '@/api/client'
import { useToastStore } from '@/stores/toast'
import SignupView from '../SignupView.vue'

vi.mock('@/api/auth')

const user = { id: '1', username: 'yamada_taro', displayName: 'yamada_taro', email: 'yamada@example.com' }

async function setup() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: { template: '<p>タイムライン</p>' } },
      { path: '/signup', component: SignupView },
      { path: '/login', component: { template: '<p>ログイン</p>' } },
    ],
  })
  await router.push('/signup')
  await router.isReady()
  render(SignupView, { global: { plugins: [pinia, router] } })
  return { router, u: userEvent.setup() }
}

const field = (label: string) => screen.getByLabelText(label, { exact: false, selector: 'input' })
const email = () => field('メールアドレス')
const password = () => screen.getByLabelText('パスワード')
const confirm = () => screen.getByLabelText('パスワード（確認）')
const username = () => field('ユーザー名')
const button = () => screen.getByRole('button', { name: '登録する' })

async function fill(u: ReturnType<typeof userEvent.setup>, values = { email: 'yamada@example.com', password: 'password123', confirm: 'password123', username: '@yamada_taro' }) {
  await u.type(email(), values.email)
  await u.type(password(), values.password)
  await u.type(confirm(), values.confirm)
  await u.type(username(), values.username)
}

describe('SignupView', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it('開くと、メールアドレスの欄が選ばれている', async () => {
    await setup()
    await waitFor(() => expect(email()).toHaveFocus())
  })

  it('SV-01 問題のある項目のすぐ下に文言を出し、最初の問題の欄を選ぶ。サーバーには送らない', async () => {
    const { u } = await setup()
    await fill(u, { email: 'abc', password: 'short', confirm: 'other', username: 'やまだ' })
    await u.click(button())
    expect(screen.getByText('メールアドレスの形式が正しくありません')).toBeInTheDocument()
    expect(screen.getByText('パスワードは8文字以上、72文字以内で入力してください')).toBeInTheDocument()
    expect(screen.getByText('パスワードが一致しません')).toBeInTheDocument()
    expect(screen.getByText('ユーザー名には半角英数字と _ だけが使えます')).toBeInTheDocument()
    await waitFor(() => expect(email()).toHaveFocus())
    expect(authApi.register).not.toHaveBeenCalled()
  })

  it('SV-08 最初の問題がパスワード（確認）なら、その欄を選ぶ', async () => {
    const { u } = await setup()
    await fill(u, { email: 'a@example.com', password: 'password123', confirm: 'password124', username: 'yamada' })
    await u.click(button())
    expect(confirm()).toHaveFocus()
  })

  it('SV-02 文言は入力欄と結ばれている（読み上げソフトに伝わる）', async () => {
    const { u } = await setup()
    await u.click(button())
    expect(email()).toHaveAttribute('aria-invalid', 'true')
    expect(email()).toHaveAccessibleDescription('メールアドレスを入力してください')
  })

  it('SV-03 登録できたら、タイムラインへ移り「アカウントを作りました」と知らせる。@ は取って送る', async () => {
    vi.mocked(authApi.register).mockResolvedValue(user)
    const { router, u } = await setup()
    await fill(u)
    await u.click(button())
    expect(authApi.register).toHaveBeenCalledWith({ email: 'yamada@example.com', password: 'password123', username: 'yamada_taro' })
    expect(router.currentRoute.value.fullPath).toBe('/')
    expect(useToastStore().message).toBe('アカウントを作りました')
  })

  it('SV-04 サーバーの重なりのエラーを、その項目の下に出し、パスワードの2つの欄を空にする', async () => {
    vi.mocked(authApi.register).mockRejectedValue(
      new ApiError({
        status: 409,
        code: 'DUPLICATE',
        detail: '重なり',
        errors: { username: ['このユーザー名はすでに使われています'], other: ['知らない項目'] },
      }),
    )
    const { u } = await setup()
    await fill(u)
    await u.click(button())
    expect(screen.getByText('このユーザー名はすでに使われています')).toBeInTheDocument()
    expect(screen.queryByText('知らない項目')).not.toBeInTheDocument()
    expect(password()).toHaveValue('')
    expect(confirm()).toHaveValue('')
    expect(username()).toHaveFocus()
  })

  it('SV-05 サーバーのそれ以外のエラーは、ボタンの上にまとめて出す', async () => {
    vi.mocked(authApi.register).mockRejectedValueOnce(
      new ApiError({ status: 500, code: 'INTERNAL_ERROR', detail: '処理できませんでした。もう一度お試しください', errorId: 'e1' }),
    )
    const { u } = await setup()
    await fill(u)
    await u.click(button())
    expect(screen.getByRole('alert')).toHaveTextContent('処理できませんでした。もう一度お試しください（エラー番号：e1）')

    vi.mocked(authApi.register).mockRejectedValueOnce(new Error('x'))
    await u.type(password(), 'password123')
    await u.type(confirm(), 'password123')
    await u.click(button())
    expect(screen.getByRole('alert')).toHaveTextContent('処理できませんでした。もう一度お試しください')
  })

  it('SV-06 送っているあいだは、ボタンを押せない', async () => {
    let finish: (value: typeof user) => void = () => {}
    vi.mocked(authApi.register).mockReturnValue(new Promise((resolve) => (finish = resolve)))
    const { u } = await setup()
    await fill(u)
    await u.click(button())
    expect(button()).toBeDisabled()
    finish(user)
  })

  it('SV-07 「ログイン」へのリンクがある', async () => {
    await setup()
    expect(screen.getByRole('link', { name: 'ログイン' })).toHaveAttribute('href', '/login')
  })
})
