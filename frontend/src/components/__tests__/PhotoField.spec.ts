// S-9 の写真の欄（docs/テスト設計/05_画面の部品.md PF-01〜08。根拠：画面設計 12.2、機能定義書 05 4.5）
import { fireEvent, render, screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import PhotoField, { type PhotoChoice } from '../PhotoField.vue'

const jpeg = (name = 'book.jpg', size = 1000) => new File([new Uint8Array(size)], name, { type: 'image/jpeg' })

/** v-model を親のように持って描く。currentUrl：編集の形の今の写真 */
function setup(currentUrl: string | null = null, error = '') {
  const choice = ref<PhotoChoice>({ kind: 'keep' })
  const view = render({
    components: { PhotoField },
    setup: () => ({ choice, currentUrl, error }),
    template: '<PhotoField id="photo" v-model="choice" :current-url="currentUrl" :error="error" />',
  })
  // 種類の合わないファイルも選べるようにする（accept で絞らない。画面のチェックを確かめるため）
  return { u: userEvent.setup({ applyAccept: false }), choice, view }
}

const fileInput = () => document.querySelector<HTMLInputElement>('#photo-input') as HTMLInputElement
const preview = () => screen.queryByRole('img', { name: '写真の下見' })

describe('PhotoField', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('PF-01 初めは「写真を選ぶ」だけで下見はない。押すとファイルを選ぶ画面を開く。受け付ける種類は JPEG・PNG・WebP', async () => {
    const { u } = setup()
    expect(screen.getByRole('group', { name: '写真' })).toBeInTheDocument()
    expect(preview()).not.toBeInTheDocument()
    const click = vi.spyOn(fileInput(), 'click')
    await u.click(screen.getByRole('button', { name: '写真を選ぶ' }))
    expect(click).toHaveBeenCalled()
    expect(fileInput()).toHaveAttribute('accept', 'image/jpeg,image/png,image/webp')
  })

  it('PF-02 写真を選ぶと下見を出し、ボタンは「写真を変える」になる。選び直すと前の下見の URL を放す', async () => {
    const revoke = vi.spyOn(URL, 'revokeObjectURL')
    const { u, choice } = setup()
    await u.upload(fileInput(), jpeg())
    expect(choice.value).toEqual({ kind: 'new', file: expect.any(File) })
    const first = preview()?.getAttribute('src')
    expect(first).toMatch(/^blob:/)
    expect(screen.getByRole('button', { name: '写真を変える' })).toBeInTheDocument()

    await u.upload(fileInput(), jpeg('other.jpg'))
    expect(preview()?.getAttribute('src')).not.toBe(first)
    expect(revoke).toHaveBeenCalledWith(first)
  })

  it('PF-03 「×」で外すと下見が消え、「写真を選ぶ」に戻ってそこを選ぶ。URL も放す', async () => {
    const revoke = vi.spyOn(URL, 'revokeObjectURL')
    const { u, choice } = setup()
    await u.upload(fileInput(), jpeg())
    const url = preview()?.getAttribute('src')
    await u.click(screen.getByRole('button', { name: '写真を外す' }))
    expect(choice.value).toEqual({ kind: 'keep' })
    expect(preview()).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '写真を選ぶ' })).toHaveFocus()
    expect(revoke).toHaveBeenCalledWith(url)
  })

  it.each([
    ['GIF', new File(['x'], 'anim.gif', { type: 'image/gif' }), '写真は JPEG、PNG、WebP のどれかにしてください'],
    ['5MB を1バイト超える JPEG', jpeg('big.jpg', 5 * 1024 * 1024 + 1), '写真は5MBまでです'],
  ])('PF-04 %s は付けず、欄の下に理由を出してボタンと結び付ける', async (_label, file, message) => {
    const { u, choice } = setup()
    await u.upload(fileInput(), file)
    expect(choice.value).toEqual({ kind: 'keep' })
    expect(preview()).not.toBeInTheDocument()
    const button = screen.getByRole('button', { name: '写真を選ぶ' })
    expect(button).toHaveAccessibleDescription(message)
    expect(button).toHaveAttribute('aria-invalid', 'true')
    // 正しい写真を選び直すと、理由は消える
    await u.upload(fileInput(), jpeg())
    expect(screen.queryByText(message)).not.toBeInTheDocument()
  })

  it('PF-05 5MB ちょうどの写真は付けられる', async () => {
    const { u, choice } = setup()
    await u.upload(fileInput(), jpeg('just.jpg', 5 * 1024 * 1024))
    expect(choice.value.kind).toBe('new')
  })

  it('PF-06 編集の形：今の写真を下見に出して開く。「×」で外す印にし、選んだあとに「×」でも外す印になる', async () => {
    const { u, choice } = setup('https://s3.example/old.jpg')
    expect(preview()).toHaveAttribute('src', 'https://s3.example/old.jpg')
    expect(screen.getByRole('button', { name: '写真を変える' })).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: '写真を外す' }))
    expect(choice.value).toEqual({ kind: 'remove' })
    expect(preview()).not.toBeInTheDocument()

    await u.upload(fileInput(), jpeg())
    await u.click(screen.getByRole('button', { name: '写真を外す' }))
    expect(choice.value).toEqual({ kind: 'remove' })
  })

  it('PF-07 サーバーが返した理由も欄の下に出す。何も選ばずに閉じたら何も変えない。部品を片付けると URL を放す', async () => {
    const revoke = vi.spyOn(URL, 'revokeObjectURL')
    const { u, choice, view } = setup(null, '写真を保存できませんでした')
    expect(screen.getByRole('button', { name: '写真を選ぶ' })).toHaveAccessibleDescription('写真を保存できませんでした')
    await fireEvent.change(fileInput())
    expect(choice.value).toEqual({ kind: 'keep' })

    await u.upload(fileInput(), jpeg())
    const url = preview()?.getAttribute('src')
    view.unmount()
    expect(revoke).toHaveBeenCalledWith(url)
  })

  it('PF-08 ファイルを選ぶ画面を閉じたときの cancel は、外側（ダイアログ）へ伝えない（#76）', () => {
    setup()
    const outside = vi.fn<() => void>()
    document.addEventListener('cancel', outside)
    fileInput().dispatchEvent(new Event('cancel', { bubbles: true }))
    document.removeEventListener('cancel', outside)
    expect(outside).not.toHaveBeenCalled()
  })
})
