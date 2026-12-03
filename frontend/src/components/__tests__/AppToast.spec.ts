// お知らせ（トースト）。出て、数秒で消える（docs/画面設計.md 4章）
import { render, screen } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { TOAST_MS, useToastStore } from '@/stores/toast'
import AppToast from '../AppToast.vue'

describe('AppToast', () => {
  let open = false
  const show = vi.fn<() => void>(() => {
    open = true
  })
  const hide = vi.fn<() => void>(() => {
    open = false
  })

  beforeEach(() => {
    vi.useFakeTimers()
    open = false
    show.mockClear()
    hide.mockClear()
    // jsdom には popover がないので、開いているかを覚えるまねを用意する。
    // 本当には開かないので、jsdom はお知らせを「隠れている」と扱う。そのため役割で探すときは hidden: true を付ける
    HTMLElement.prototype.showPopover = show
    HTMLElement.prototype.hidePopover = hide
    const matches = HTMLElement.prototype.matches
    vi.spyOn(HTMLElement.prototype, 'matches').mockImplementation(function (this: HTMLElement, selector: string) {
      return selector === ':popover-open' ? open : matches.call(this, selector)
    })
    setActivePinia(createPinia())
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('文言を出し、数秒で消す。消したら文言も空にする', async () => {
    render(AppToast)
    const toast = useToastStore()
    toast.show('ログアウトしました')
    await nextTick()
    expect(screen.getByRole('status', { hidden: true })).toHaveTextContent('ログアウトしました')
    expect(show).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(TOAST_MS)
    expect(hide).toHaveBeenCalledTimes(1)
    expect(toast.message).toBe('')
  })

  it('出ているあいだに次の文言が来たら、出し直す（前のダイアログより前に出すため）。エラーは赤くする', async () => {
    render(AppToast)
    const toast = useToastStore()
    toast.show('1つめ')
    await nextTick()
    toast.show('2つめ', true)
    await nextTick()
    expect(hide).toHaveBeenCalledTimes(1)
    expect(show).toHaveBeenCalledTimes(2)
    expect(screen.getByRole('status', { hidden: true })).toHaveClass('error')
  })

  it('文言が空のときは出さない', async () => {
    render(AppToast)
    const toast = useToastStore()
    toast.show('')
    await nextTick()
    expect(show).not.toHaveBeenCalled()
  })
})
