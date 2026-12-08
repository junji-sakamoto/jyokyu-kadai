// フォローボタン（docs/テスト設計/05_画面の部品.md FB-01〜04。docs/機能定義書/06_プロフィール・本棚・フォロー.md UC-10、5章）
import { render, screen, waitFor, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { ApiError } from '@/api/client'
import * as usersApi from '@/api/users'
import type { FollowState } from '@/api/users'
import { useToastStore } from '@/stores/toast'
import ConfirmDialog from '../ConfirmDialog.vue'
import FollowButton from '../FollowButton.vue'

vi.mock('@/api/users')

/** 返事をあとから返せるようにする（返事を待つあいだの画面を確かめるため） */
function deferred() {
  let resolve: (state: FollowState) => void = () => {}
  let reject: (reason: unknown) => void = () => {}
  const promise = new Promise<FollowState>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

const networkError = () => new ApiError({ status: 0, code: 'NETWORK', detail: 'つながりません' })

/** 親のまね：状態とフォロワー数を持ち、update を受けたら入れ直す（S-5 と同じ流れ） */
function setup(following: boolean) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const Parent = defineComponent({
    setup() {
      const state = ref<FollowState>({ following, followerCount: 10 })
      return () =>
        h('div', [
          h('p', `フォロワー ${state.value.followerCount}`),
          h(FollowButton, {
            username: 'suzuki',
            displayName: '鈴木花子',
            following: state.value.following,
            followerCount: state.value.followerCount,
            onUpdate: (next: FollowState) => (state.value = next),
          }),
        ])
    },
  })
  render(Parent, { global: { plugins: [pinia] } })
  render(ConfirmDialog, { global: { plugins: [pinia] } })
  return userEvent.setup()
}

const button = () => screen.getByRole('button', { name: /^フォロー/ })
const count = () => screen.getByText(/^フォロワー \d+$/).textContent

describe('FollowButton', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it('FB-01 「フォロー」は返事を待たずに「フォロー中」にし、数を1つ増やす。返事を待つあいだは押しても送らない。返ってきた数に合わせて知らせる', async () => {
    const reply = deferred()
    vi.mocked(usersApi.follow).mockReturnValue(reply.promise)
    const user = setup(false)
    expect(button()).toHaveTextContent('フォロー')

    await user.click(button())
    expect(button()).toHaveTextContent('フォロー中')
    expect(count()).toBe('フォロワー 11')
    expect(button()).toHaveAttribute('aria-disabled', 'true')
    await user.click(button())
    expect(usersApi.follow).toHaveBeenCalledTimes(1)
    expect(usersApi.follow).toHaveBeenCalledWith('suzuki')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    // ほかの人も同時にフォローしていた：サーバーの数に合わせる
    reply.resolve({ following: true, followerCount: 12 })
    await waitFor(() => expect(count()).toBe('フォロワー 12'))
    expect(button()).toHaveAttribute('aria-disabled', 'false')
    expect(useToastStore().message).toBe('鈴木花子さんをフォローしました')
  })

  it('FB-02 フォローできなければ、ボタンと数を押す前に戻し「フォローできませんでした。もう一度お試しください」', async () => {
    vi.mocked(usersApi.follow).mockRejectedValue(networkError())
    const user = setup(false)
    await user.click(button())
    await waitFor(() => expect(useToastStore().message).toBe('フォローできませんでした。もう一度お試しください'))
    expect(useToastStore().isError).toBe(true)
    expect(button()).toHaveTextContent(/^フォロー$/)
    expect(count()).toBe('フォロワー 10')
  })

  it('FB-03 「フォロー中」は S-8 で確かめる。キャンセルなら送らない。「解除する」なら、返事が来てから「フォロー」に戻し数を合わせる', async () => {
    const reply = deferred()
    vi.mocked(usersApi.unfollow).mockReturnValue(reply.promise)
    const user = setup(true)

    await user.click(button())
    const dialog = screen.getByRole('dialog', { name: '鈴木花子さんのフォローを解除しますか？' })
    // 確かめているあいだにもう一度押しても、2つ目は開かない
    await user.click(button())
    await user.click(within(dialog).getByRole('button', { name: 'キャンセル' }))
    expect(usersApi.unfollow).not.toHaveBeenCalled()
    expect(button()).toHaveTextContent('フォロー中')
    expect(button()).toHaveAttribute('aria-disabled', 'false')

    await user.click(button())
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '解除する' }))
    expect(usersApi.unfollow).toHaveBeenCalledWith('suzuki')
    // 返事が来るまでは変えない
    expect(button()).toHaveTextContent('フォロー中')
    expect(button()).toHaveAttribute('aria-disabled', 'true')
    reply.resolve({ following: false, followerCount: 9 })
    await waitFor(() => expect(button()).toHaveTextContent(/^フォロー$/))
    expect(count()).toBe('フォロワー 9')
  })

  it('FB-04 解除できなければ「フォローを解除できませんでした。もう一度お試しください」。「フォロー中」のまま', async () => {
    vi.mocked(usersApi.unfollow).mockRejectedValue(networkError())
    const user = setup(true)
    await user.click(button())
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '解除する' }))
    await waitFor(() => expect(useToastStore().message).toBe('フォローを解除できませんでした。もう一度お試しください'))
    expect(button()).toHaveTextContent('フォロー中')
    expect(count()).toBe('フォロワー 10')
  })
})
