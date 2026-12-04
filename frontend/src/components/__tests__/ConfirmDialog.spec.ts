// S-8 確認ダイアログ（docs/テスト設計/05_画面の部品.md CD-01〜04。docs/画面設計.md 12.1）
import { render, screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, describe, expect, it } from 'vitest'
import { useConfirmStore } from '@/stores/confirm'
import ConfirmDialog from '../ConfirmDialog.vue'

/** 開く前に選んでいた部品（閉じたらここへ戻す） */
let opener: HTMLButtonElement

function setup() {
  const pinia = createPinia()
  setActivePinia(pinia)
  opener = document.createElement('button')
  opener.textContent = '開く前のボタン'
  document.body.append(opener)
  opener.focus()
  render(ConfirmDialog, { global: { plugins: [pinia] } })
  const confirm = useConfirmStore()
  const answer = confirm.ask({ message: 'このレビューを削除しますか？', okLabel: '削除する', danger: true })
  return { u: userEvent.setup(), answer }
}

const dialog = () => document.querySelector('dialog') as HTMLDialogElement

/** Esc を押したときの <dialog> の動き（cancel の合図を出し、止められなければ閉じる） */
function pressEscape(el: HTMLDialogElement) {
  const event = new Event('cancel', { cancelable: true })
  el.dispatchEvent(event)
  if (!event.defaultPrevented) el.close()
}

describe('ConfirmDialog', () => {
  afterEach(() => {
    opener.remove()
  })

  it('CD-01 文言と進むボタンを出し、「キャンセル」を選んだ状態で開く。取り消せない操作のボタンは赤', async () => {
    setup()
    await waitFor(() => expect(dialog().open).toBe(true))
    expect(screen.getByText('このレビューを削除しますか？')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'キャンセル' })).toHaveFocus()
    expect(screen.getByRole('button', { name: '削除する' })).toHaveClass('button-danger')
  })

  it('CD-02 進むボタンで true を返して閉じ、開く前の部品へフォーカスを戻す', async () => {
    const { u, answer } = setup()
    await waitFor(() => expect(dialog().open).toBe(true))
    await u.click(screen.getByRole('button', { name: '削除する' }))
    await expect(answer).resolves.toBe(true)
    expect(dialog().open).toBe(false)
    expect(opener).toHaveFocus()
  })

  it('CD-03 「キャンセル」で false を返して閉じる', async () => {
    const { u, answer } = setup()
    await waitFor(() => expect(dialog().open).toBe(true))
    await u.click(screen.getByRole('button', { name: 'キャンセル' }))
    await expect(answer).resolves.toBe(false)
    expect(opener).toHaveFocus()
  })

  it('CD-04 Esc は「キャンセル」と同じ', async () => {
    const { answer } = setup()
    await waitFor(() => expect(dialog().open).toBe(true))
    pressEscape(dialog())
    await expect(answer).resolves.toBe(false)
  })
})
