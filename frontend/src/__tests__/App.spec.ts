// 見出し（docs/テスト設計/05_画面の部品.md HD-01〜04）
import { render, screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import * as authApi from '@/api/auth'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import App from '../App.vue'

vi.mock('@/api/auth')

async function setup(loggedIn: boolean) {
  const pinia = createPinia()
  setActivePinia(pinia)
  if (loggedIn) {
    vi.mocked(authApi.login).mockResolvedValue({ id: '1', username: 'yamada', displayName: 'yamada', email: 'yamada@example.com' })
    await useAuthStore().login({ email: 'a', password: 'b' })
  }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: { template: '<h1>タイムライン</h1>' } },
      { path: '/login', name: 'login', component: { template: '<h1>ログイン画面</h1>' } },
      { path: '/users/:username', name: 'profile', component: { template: '<h1>本棚</h1>' } },
    ],
  })
  await router.push('/')
  await router.isReady()
  // jsdom には popover がないので、お知らせの部品が使うところだけを用意する
  HTMLElement.prototype.showPopover ??= vi.fn<() => void>()
  HTMLElement.prototype.hidePopover ??= vi.fn<() => void>()
  render(App, { global: { plugins: [pinia, router] } })
  return { router, u: userEvent.setup() }
}

describe('App', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it('HD-01 ログインしていると、見出し（アプリ名、ホーム、ログアウト）を出す', async () => {
    await setup(true)
    expect(screen.getByRole('link', { name: '読書記録 SNS' })).toHaveAttribute('href', '/')
    expect(screen.getByRole('link', { name: 'ホーム' })).toHaveAttribute('href', '/')
    expect(screen.getByRole('button', { name: 'ログアウト' })).toBeInTheDocument()
  })

  it('HD-01 ログインしていないと、見出しを出さない', async () => {
    await setup(false)
    expect(screen.queryByRole('banner')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'ログアウト' })).not.toBeInTheDocument()
  })

  it('HD-02 ログアウトを押すと、ログイン画面へ移り「ログアウトしました」と知らせる', async () => {
    vi.mocked(authApi.logout).mockResolvedValue(undefined)
    const { router, u } = await setup(true)
    await u.click(screen.getByRole('button', { name: 'ログアウト' }))
    expect(authApi.logout).toHaveBeenCalled()
    expect(router.currentRoute.value.name).toBe('login')
    expect(useToastStore().message).toBe('ログアウトしました')
    expect(screen.queryByRole('banner')).not.toBeInTheDocument()
  })

  it('HD-03 ログアウトを送っているあいだは、ボタンを押せない（#38）', async () => {
    let finish: () => void = () => {}
    vi.mocked(authApi.logout).mockReturnValue(new Promise<void>((resolve) => (finish = resolve)))
    const { u } = await setup(true)
    const button = screen.getByRole('button', { name: 'ログアウト' })
    await u.click(button)
    expect(button).toBeDisabled()
    await u.click(button)
    expect(authApi.logout).toHaveBeenCalledTimes(1)
    finish()
  })
  it('HD-04 見出しの📚は、自分の本棚（S-5）へのリンク。読み上げの名前は「自分の本棚」（#88）', async () => {
    const { router, u } = await setup(true)
    const shelf = screen.getByRole('link', { name: '自分の本棚' })
    expect(shelf).toHaveAttribute('href', '/users/yamada')
    await u.click(shelf)
    expect(router.currentRoute.value.fullPath).toBe('/users/yamada')
  })

})
