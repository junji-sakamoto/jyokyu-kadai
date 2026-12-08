// S-6 プロフィール編集（docs/テスト設計/05_画面の部品.md PE-01〜07。docs/画面設計.md 10章・13章、docs/機能定義書/06_プロフィール・本棚・フォロー.md 4.3・5章）
import { render, screen, waitFor, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import { ApiError } from '@/api/client'
import * as usersApi from '@/api/users'
import type { Profile } from '@/api/users'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import ProfileEditView from '../ProfileEditView.vue'

vi.mock('@/api/users')

const ME = { id: '1', username: 'yamada', displayName: '山田', email: 'yamada@example.com' }

const profile = (over: Partial<Profile> = {}): Profile => ({
  id: '1',
  username: 'yamada',
  displayName: '山田',
  bio: '技術書を読みます',
  createdAt: '2026-12-01T00:00:00.000Z',
  followingCount: 0,
  followerCount: 0,
  readingCount: 0,
  finishedCount: 0,
  followedByMe: false,
  followsMe: false,
  ...over,
})

async function setup(): Promise<{ router: Router; user: ReturnType<typeof userEvent.setup> }> {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().user = { ...ME }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/settings/profile', name: 'profile-edit', component: ProfileEditView },
      { path: '/users/:username', name: 'profile', component: { template: '<p>本棚</p>' } },
    ],
  })
  await router.push('/settings/profile')
  await router.isReady()
  render({ template: '<RouterView />' }, { global: { plugins: [pinia, router] } })
  return { router, user: userEvent.setup() }
}

const nameInput = () => screen.getByRole('textbox', { name: '表示名' })
const bioInput = () => screen.getByRole('textbox', { name: '自己紹介' })

describe('ProfileEditView（S-6）', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it('PE-01 今の表示名と自己紹介を入れて開く。@ID とメールアドレスは文字だけで出す。自己紹介の残りの文字数を出す', async () => {
    vi.mocked(usersApi.fetchProfile).mockResolvedValue(profile())
    const { user } = await setup()
    expect(await screen.findByRole('textbox', { name: '表示名' })).toHaveValue('山田')
    expect(usersApi.fetchProfile).toHaveBeenCalledWith('yamada')
    expect(bioInput()).toHaveValue('技術書を読みます')
    expect(screen.getByText('@yamada')).toBeInTheDocument()
    expect(screen.getByText('yamada@example.com')).toBeInTheDocument()
    expect(screen.getAllByRole('textbox')).toHaveLength(2)
    expect(screen.getByText('残り 152')).toBeInTheDocument()
    await user.type(bioInput(), '📚')
    expect(screen.getByText('残り 151')).toBeInTheDocument()
  })

  it('PE-02 保存すると、前後の空白を取り除いて送り、見出しの表示名も直し、S-5 へ移って「プロフィールを保存しました」', async () => {
    vi.mocked(usersApi.fetchProfile).mockResolvedValue(profile({ bio: null }))
    vi.mocked(usersApi.updateProfile).mockResolvedValue(profile({ displayName: '山田太郎', bio: '1行目\n2行目' }))
    const { router, user } = await setup()
    await user.clear(await screen.findByRole('textbox', { name: '表示名' }))
    await user.type(nameInput(), '  山田太郎 ')
    await user.type(bioInput(), ' 1行目{Enter}2行目{Enter}')
    await user.click(screen.getByRole('button', { name: '保存' }))
    expect(usersApi.updateProfile).toHaveBeenCalledWith({ displayName: '山田太郎', bio: '1行目\n2行目' })
    await waitFor(() => expect(router.currentRoute.value.fullPath).toBe('/users/yamada'))
    expect(useAuthStore().user?.displayName).toBe('山田太郎')
    expect(useToastStore().message).toBe('プロフィールを保存しました')
  })

  it('PE-03 入力に誤りがあれば送らず、欄の下に画面設計 13章の文言を出し、最初の誤りの欄へ移る', async () => {
    vi.mocked(usersApi.fetchProfile).mockResolvedValue(profile())
    const { user } = await setup()
    await user.clear(await screen.findByRole('textbox', { name: '表示名' }))
    await user.click(screen.getByRole('button', { name: '保存' }))
    expect(screen.getByText('表示名を入力してください')).toBeInTheDocument()
    expect(nameInput()).toHaveAttribute('aria-invalid', 'true')
    expect(nameInput()).toHaveFocus()

    await user.type(nameInput(), '山田')
    await user.clear(bioInput())
    await user.click(bioInput())
    await user.paste('あ'.repeat(161))
    await user.click(screen.getByRole('button', { name: '保存' }))
    expect(screen.getByText('自己紹介は160文字以内で入力してください')).toBeInTheDocument()
    expect(screen.getByText('残り -1')).toBeInTheDocument()
    expect(bioInput()).toHaveFocus()
    expect(usersApi.updateProfile).not.toHaveBeenCalled()
  })

  it('PE-04 サーバーが項目ごとの誤り（400）を返したら、その欄の下に出す', async () => {
    vi.mocked(usersApi.fetchProfile).mockResolvedValue(profile())
    vi.mocked(usersApi.updateProfile).mockRejectedValue(
      new ApiError({
        status: 400,
        code: 'VALIDATION_FAILED',
        detail: '入力に問題があります',
        errors: { bio: ['自己紹介は160文字以内で入力してください'] },
      }),
    )
    const { user } = await setup()
    await screen.findByRole('textbox', { name: '表示名' })
    await user.click(screen.getByRole('button', { name: '保存' }))
    expect(await screen.findByText('自己紹介は160文字以内で入力してください')).toBeInTheDocument()
    expect(bioInput()).toHaveFocus()
  })

  it('PE-05 保存できなければ「保存できませんでした。もう一度お試しください」と知らせ、入力は残して、この画面にとどまる', async () => {
    vi.mocked(usersApi.fetchProfile).mockResolvedValue(profile())
    vi.mocked(usersApi.updateProfile).mockRejectedValue(new ApiError({ status: 0, code: 'NETWORK', detail: 'つながりません' }))
    const { router, user } = await setup()
    await user.type(await screen.findByRole('textbox', { name: '表示名' }), '太郎')
    await user.click(screen.getByRole('button', { name: '保存' }))
    await waitFor(() => expect(useToastStore().message).toBe('保存できませんでした。もう一度お試しください'))
    expect(useToastStore().isError).toBe(true)
    expect(nameInput()).toHaveValue('山田太郎')
    expect(router.currentRoute.value.fullPath).toBe('/settings/profile')
    expect(useAuthStore().user?.displayName).toBe('山田')
  })

  it('PE-06 送っているあいだは、保存もキャンセルも押せない。「キャンセル」は送らずに S-5 へ戻る', async () => {
    vi.mocked(usersApi.fetchProfile).mockResolvedValue(profile())
    let finish: (p: Profile) => void = () => {}
    vi.mocked(usersApi.updateProfile).mockReturnValue(new Promise((resolve) => (finish = resolve)))
    const { router, user } = await setup()
    await screen.findByRole('textbox', { name: '表示名' })
    await user.click(screen.getByRole('button', { name: '保存' }))
    expect(screen.getByRole('button', { name: '保存' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'キャンセル' })).toBeDisabled()
    finish(profile())
    await waitFor(() => expect(router.currentRoute.value.fullPath).toBe('/users/yamada'))

    vi.mocked(usersApi.updateProfile).mockClear()
    await router.push('/settings/profile')
    await user.click(await screen.findByRole('button', { name: 'キャンセル' }))
    await waitFor(() => expect(router.currentRoute.value.fullPath).toBe('/users/yamada'))
    expect(usersApi.updateProfile).not.toHaveBeenCalled()
  })

  it('PE-07 今の値を読めなければ「読み込めませんでした」と「再読み込み」', async () => {
    vi.mocked(usersApi.fetchProfile)
      .mockRejectedValueOnce(new ApiError({ status: 0, code: 'NETWORK', detail: 'つながりません' }))
      .mockResolvedValueOnce(profile())
    const { user } = await setup()
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('読み込めませんでした')
    await user.click(within(alert).getByRole('button', { name: '再読み込み' }))
    expect(await screen.findByRole('textbox', { name: '表示名' })).toHaveValue('山田')
  })
})
