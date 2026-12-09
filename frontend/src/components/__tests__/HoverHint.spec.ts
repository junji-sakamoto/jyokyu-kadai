// 吹き出し（docs/テスト設計/05_画面の部品.md HH-01〜05。docs/画面設計.md 4章。#122）
// 出す・出さないは main.css で決めるので、ここでは、つながり（aria-describedby）と Esc で消す印を確かめる
import { fireEvent, render, screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import HoverHint from '../HoverHint.vue'

const Link = defineComponent({
  setup() {
    return () =>
      h(
        HoverHint,
        { text: '鈴木さんのページを開きます（フォローはここから）' },
        { default: ({ describedby }: { describedby: string }) => h('a', { href: '/users/suzuki', 'aria-describedby': describedby }, '鈴木') },
      )
  },
})

const tooltip = () => screen.getByRole('tooltip', { hidden: true })
const wrapper = () => tooltip().parentElement as HTMLElement

describe('HoverHint', () => {
  it('HH-01 吹き出しの文がリンクの説明として読まれる', () => {
    render(Link)
    expect(tooltip()).toHaveTextContent('鈴木さんのページを開きます（フォローはここから）')
    expect(screen.getByRole('link', { name: '鈴木' })).toHaveAccessibleDescription(
      '鈴木さんのページを開きます（フォローはここから）',
    )
  })

  it('HH-02 マウスを重ねて Esc を押すと消え、マウスが離れたら元に戻る', async () => {
    render(Link)
    await fireEvent.mouseEnter(wrapper())
    await fireEvent.keyDown(document, { key: 'Escape' })
    expect(wrapper()).toHaveClass('hover-hint-dismissed')

    await fireEvent.mouseLeave(wrapper())
    expect(wrapper()).not.toHaveClass('hover-hint-dismissed')
  })

  it('HH-03 キーボードで選んで Esc を押すと消え、選択が離れたら元に戻る。ほかのキーでは消えない', async () => {
    const user = userEvent.setup()
    render(Link)
    await user.tab()
    expect(screen.getByRole('link', { name: '鈴木' })).toHaveFocus()
    await user.keyboard('{Shift}')
    expect(wrapper()).not.toHaveClass('hover-hint-dismissed')

    await user.keyboard('{Escape}')
    expect(wrapper()).toHaveClass('hover-hint-dismissed')

    await user.tab()
    expect(wrapper()).not.toHaveClass('hover-hint-dismissed')
  })

  it('HH-05 初めは下に出す形。placement="above" なら上に出す形（ユーザー名の吹き出しが書籍名をふさがないように）', () => {
    const { unmount } = render(Link)
    expect(wrapper()).not.toHaveClass('hover-hint-above')
    unmount()

    render(HoverHint, { props: { text: '上に出す', placement: 'above' }, slots: { default: '<a href="/">リンク</a>' } })
    expect(wrapper()).toHaveClass('hover-hint-above')
  })

  it('HH-04 マウスも選択も離れているときは、Esc を押しても何もしない', async () => {
    render(Link)
    await fireEvent.keyDown(document, { key: 'Escape' })
    expect(wrapper()).not.toHaveClass('hover-hint-dismissed')
  })
})
