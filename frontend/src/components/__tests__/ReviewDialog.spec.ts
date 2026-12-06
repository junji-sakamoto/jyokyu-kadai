// S-9 レビューのダイアログ（docs/テスト設計/05_画面の部品.md RV-01〜18。docs/画面設計.md 12.2・13章）
import { render, screen, waitFor, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/api/client'
import * as reviewsApi from '@/api/reviews'
import type { Review } from '@/api/reviews'
import { useToastStore } from '@/stores/toast'
import ConfirmDialog from '../ConfirmDialog.vue'
import ReviewDialog from '../ReviewDialog.vue'

vi.mock('@/api/reviews')

const existing: Review = {
  id: '7',
  user: { id: '1', username: 'yamada', displayName: '山田' },
  bookTitle: '星の王子さま',
  author: 'サン＝テグジュペリ',
  rating: 4,
  status: 'FINISHED',
  body: '面白かった',
  photoUrl: null,
  helpfulCount: 0,
  helpfulByMe: false,
  replyCount: 0,
  finishedAt: '2026-12-01T00:00:00.000Z',
  createdAt: '2026-12-01T00:00:00.000Z',
  editedAt: null,
}

function setup(review: Review | null = null) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const onSaved = vi.fn<(r: Review) => void>()
  const onClose = vi.fn<() => void>()
  render(ReviewDialog, { props: { review, onSaved, onClose }, global: { plugins: [pinia] } })
  render(ConfirmDialog, { global: { plugins: [pinia] } })
  return { u: userEvent.setup(), onSaved, onClose }
}

const reviewDialog = () => screen.getByRole('dialog', { name: /レビューを(書く|編集)/ }) as HTMLDialogElement
const title = () => screen.getByRole('textbox', { name: '書籍名' })
const author = () => screen.getByRole('textbox', { name: '著者' })
const body = () => screen.getByRole('textbox', { name: '感想' })
const submit = (name = '投稿する') => screen.getByRole('button', { name })
/** 押せないボタンを押そうとする（押せないボタンは合図を出さないので、包んだ部品を押す） */
const pressGuard = (u: ReturnType<typeof userEvent.setup>, name = '投稿する') => u.click(submit(name).parentElement as HTMLElement)

async function fill(u: ReturnType<typeof userEvent.setup>) {
  await u.type(title(), '  星の王子さま  ')
  await u.click(screen.getByRole('radio', { name: '星4つ' }))
  await u.type(body(), '面白かった')
}

function pressEscape(el: HTMLDialogElement) {
  const event = new Event('cancel', { cancelable: true })
  el.dispatchEvent(event)
  if (!event.defaultPrevented) el.close()
}

describe('ReviewDialog', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it('RV-01 作る形：見出し「レビューを書く」、書籍名を選んで開く。読書中・星は未選択・残り 1000', async () => {
    setup()
    expect(reviewDialog().open).toBe(true)
    expect(screen.getByRole('heading', { name: 'レビューを書く' })).toBeInTheDocument()
    await waitFor(() => expect(title()).toHaveFocus())
    expect(screen.getByRole('radio', { name: '読書中' })).toBeChecked()
    expect(screen.getByText('未選択')).toBeInTheDocument()
    expect(screen.getByText('残り 1000')).toBeInTheDocument()
    expect(submit()).toBeDisabled()
  })

  it('RV-02 編集の形：見出し「レビューを編集」、今の値を入れて開き、「保存」を押せる', async () => {
    setup(existing)
    expect(screen.getByRole('heading', { name: 'レビューを編集' })).toBeInTheDocument()
    expect(title()).toHaveValue('星の王子さま')
    expect(author()).toHaveValue('サン＝テグジュペリ')
    expect(screen.getByRole('radio', { name: '読了' })).toBeChecked()
    expect(screen.getByRole('radio', { name: '星4つ' })).toBeChecked()
    expect(screen.getByText('星4つ', { selector: '.stars-text' })).toBeInTheDocument()
    expect(body()).toHaveValue('面白かった')
    expect(submit('保存')).toBeEnabled()
  })

  it('RV-03 足りないと押せず、理由を読み上げにも伝える。押そうとすると、お知らせと各欄の下に理由を出し、最初の欄を選ぶ', async () => {
    const { u } = setup()
    expect(submit()).toHaveAccessibleDescription('書籍名を入力してください')
    await u.type(author(), 'x')
    await pressGuard(u)
    expect(useToastStore().message).toBe('書籍名を入力してください')
    expect(useToastStore().isError).toBe(true)
    expect(title()).toHaveAccessibleDescription('書籍名を入力してください')
    expect(screen.getByText('星評価を選んでください')).toBeInTheDocument()
    expect(screen.getByText('感想を入力してください')).toBeInTheDocument()
    await waitFor(() => expect(title()).toHaveFocus())
    // 直すと、その欄の文言は消える
    await u.type(title(), '本')
    expect(screen.queryByText('書籍名を入力してください')).not.toBeInTheDocument()
    expect(reviewsApi.createReview).not.toHaveBeenCalled()
  })

  it('RV-04 残りの文字数：50以下で色を変え、超えたらマイナスにして押せなくする', async () => {
    const { u } = setup()
    await u.click(body())
    await u.paste('あ'.repeat(950))
    expect(screen.getByText('残り 50')).toHaveClass('counter', 'warn')
    await u.paste('あ'.repeat(51))
    expect(screen.getByText('残り -1')).toHaveClass('counter', 'over')
    await u.type(title(), '本')
    await u.click(screen.getByRole('radio', { name: '星3つ' }))
    expect(submit()).toHaveAccessibleDescription('感想は1000文字以内にしてください（今は1001文字）')
  })

  it('RV-05 投稿できたら、前後の空白を取って送り、「レビューを投稿しました」と出して閉じる', async () => {
    vi.mocked(reviewsApi.createReview).mockResolvedValue({ ...existing, id: '8' })
    const { u, onSaved, onClose } = setup()
    await fill(u)
    await u.click(submit())
    expect(reviewsApi.createReview).toHaveBeenCalledWith({
      bookTitle: '星の王子さま',
      author: '',
      status: 'READING',
      rating: 4,
      body: '面白かった',
    })
    expect(useToastStore().message).toBe('レビューを投稿しました')
    expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ id: '8' }))
    expect(onClose).toHaveBeenCalled()
    // 閉じたダイアログは読み上げの対象から外れるので、要素を直接見る
    expect(document.querySelector<HTMLDialogElement>('dialog.dialog-wide')?.open).toBe(false)
  })

  it('RV-06 編集の形で保存できたら、同じ id で送り「レビューを保存しました」', async () => {
    vi.mocked(reviewsApi.updateReview).mockResolvedValue({ ...existing, rating: 2 })
    const { u, onSaved } = setup(existing)
    await u.click(screen.getByRole('radio', { name: '星2つ' }))
    await u.click(submit('保存'))
    expect(reviewsApi.updateReview).toHaveBeenCalledWith('7', expect.objectContaining({ rating: 2, status: 'FINISHED' }))
    expect(useToastStore().message).toBe('レビューを保存しました')
    expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ rating: 2 }))
  })

  it('RV-07 サーバーの項目ごとのエラーは、その欄の下に出す。閉じずに入力を残す', async () => {
    vi.mocked(reviewsApi.createReview).mockRejectedValue(
      new ApiError({ status: 400, code: 'VALIDATION_FAILED', detail: '入力', errors: { body: ['感想を入力してください'] } }),
    )
    const { u, onClose } = setup()
    await fill(u)
    await u.click(submit())
    expect(body()).toHaveAccessibleDescription(expect.stringContaining('感想を入力してください'))
    await waitFor(() => expect(body()).toHaveFocus())
    expect(reviewDialog().open).toBe(true)
    expect(onClose).not.toHaveBeenCalled()
    expect(title()).toHaveValue('  星の王子さま  ')
  })

  it('RV-08 それ以外のエラーは、ダイアログの中に「投稿できませんでした」／「保存できませんでした」', async () => {
    vi.mocked(reviewsApi.createReview).mockRejectedValue(new ApiError({ status: 0, code: 'NETWORK', detail: 'つながりません' }))
    const { u } = setup()
    await fill(u)
    await u.click(submit())
    expect(within(reviewDialog()).getByRole('alert')).toHaveTextContent('投稿できませんでした。もう一度お試しください')
    expect(body()).toHaveValue('面白かった')
  })

  it('RV-08 保存できなかったときは、エラー番号も添える', async () => {
    vi.mocked(reviewsApi.updateReview).mockRejectedValue(
      new ApiError({ status: 500, code: 'INTERNAL_ERROR', detail: '処理できませんでした', errorId: 'e1' }),
    )
    const { u } = setup(existing)
    await u.click(submit('保存'))
    expect(screen.getByRole('alert')).toHaveTextContent('保存できませんでした。もう一度お試しください（エラー番号：e1）')
  })

  it('RV-09 送っているあいだは、進むボタンも「キャンセル」も押せない', async () => {
    let finish: (r: Review) => void = () => {}
    vi.mocked(reviewsApi.createReview).mockReturnValue(new Promise((resolve) => (finish = resolve)))
    const { u } = setup()
    await fill(u)
    await u.click(submit())
    expect(submit()).toBeDisabled()
    expect(screen.getByRole('button', { name: 'キャンセル' })).toBeDisabled()
    await pressGuard(u)
    expect(reviewsApi.createReview).toHaveBeenCalledTimes(1)
    finish(existing)
  })

  it('RV-10 何も書き換えていなければ、「キャンセル」ですぐ閉じる', async () => {
    const { u, onClose } = setup(existing)
    await u.click(screen.getByRole('button', { name: 'キャンセル' }))
    expect(onClose).toHaveBeenCalled()
    expect(screen.queryByText('入力した内容を破棄しますか？')).not.toBeInTheDocument()
  })

  it('RV-12 「必須」の印は読み上げの名前に入れず、必須の状態として伝える（#51）', () => {
    setup()
    expect(screen.getByRole('textbox', { name: '書籍名' })).toBeRequired()
    expect(screen.getByRole('textbox', { name: '感想' })).toBeRequired()
    expect(screen.getByRole('textbox', { name: '著者' })).not.toBeRequired()
    // ラジオボタンは、まとまりに必須を付ける（1つずつに付けると、選ぶ前から「無効」と読まれる）
    expect(screen.getByRole('radiogroup', { name: 'ステータス' })).toBeRequired()
    expect(screen.getByRole('radiogroup', { name: '星評価' })).toBeRequired()
    expect(screen.getByRole('radio', { name: '星1つ' })).not.toBeInvalid()
    // 見た目の印は残す
    expect(screen.getAllByText('必須')).toHaveLength(4)
  })

  it('RV-11 書き換えていたら、「キャンセル」と Esc で破棄を確かめる。「破棄する」で閉じる', async () => {
    const { u, onClose } = setup()
    await u.type(title(), '本')
    await u.click(screen.getByRole('button', { name: 'キャンセル' }))
    expect(await screen.findByText('入力した内容を破棄しますか？')).toBeInTheDocument()
    // 確認の「キャンセル」なら、書いたまま残る（ボタンが2つあるので、確認ダイアログの中を探す）
    const confirmDialog = () => screen.getByRole('dialog', { name: '入力した内容を破棄しますか？' })
    await u.click(within(confirmDialog()).getByRole('button', { name: 'キャンセル' }))
    expect(onClose).not.toHaveBeenCalled()
    expect(title()).toHaveValue('本')

    pressEscape(reviewDialog())
    expect(reviewDialog().open).toBe(true)
    await waitFor(() => expect(within(confirmDialog()).getByRole('button', { name: '破棄する' })).toHaveClass('button-danger'))
    await u.click(within(confirmDialog()).getByRole('button', { name: '破棄する' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
  })
  describe('写真（#73）', () => {
    const photoInput = () => document.querySelector<HTMLInputElement>('#review-photo-input') as HTMLInputElement
    const jpeg = () => new File(['x'], 'book.jpg', { type: 'image/jpeg' })
    const withPhoto: Review = { ...existing, photoUrl: 'https://s3.example/old.jpg' }

    it('RV-13 作る形で写真を選ぶと、レビューと一緒に photo として送る', async () => {
      vi.mocked(reviewsApi.createReview).mockResolvedValue({ ...existing, id: '8' })
      const { u } = setup()
      await fill(u)
      await u.upload(photoInput(), jpeg())
      expect(screen.getByRole('img', { name: '写真の下見' })).toBeInTheDocument()
      await u.click(submit())
      expect(reviewsApi.createReview).toHaveBeenCalledWith(expect.objectContaining({ photo: expect.any(File) }))
      expect(vi.mocked(reviewsApi.createReview).mock.calls[0]?.[0]).not.toHaveProperty('removePhoto')
    })

    it('RV-14 写真だけを変えても、「キャンセル」で破棄を確かめる', async () => {
      const { u, onClose } = setup(withPhoto)
      await u.click(screen.getByRole('button', { name: '写真を外す' }))
      await u.click(screen.getByRole('button', { name: 'キャンセル' }))
      expect(await screen.findByText('入力した内容を破棄しますか？')).toBeInTheDocument()
      expect(onClose).not.toHaveBeenCalled()
    })

    it('RV-15 編集の形：今の写真を下見に出す。変えずに保存すると写真の項目は送らず、外して保存すると removePhoto を送る', async () => {
      vi.mocked(reviewsApi.updateReview).mockResolvedValue(withPhoto)
      const { u } = setup(withPhoto)
      expect(screen.getByRole('img', { name: '写真の下見' })).toHaveAttribute('src', 'https://s3.example/old.jpg')
      await u.click(submit('保存'))
      const kept = vi.mocked(reviewsApi.updateReview).mock.calls[0]?.[1]
      expect(kept).not.toHaveProperty('photo')
      expect(kept).not.toHaveProperty('removePhoto')

      vi.mocked(reviewsApi.updateReview).mockClear()
      setup(withPhoto)
      const dialogs = screen.getAllByRole('dialog', { name: 'レビューを編集' })
      const second = dialogs[dialogs.length - 1] as HTMLElement
      await u.click(within(second).getByRole('button', { name: '写真を外す' }))
      await u.click(within(second).getByRole('button', { name: '保存' }))
      expect(reviewsApi.updateReview).toHaveBeenCalledWith('7', expect.objectContaining({ removePhoto: true }))
    })

    it('RV-16 サーバーが写真の問題（errors.photo）を返したら欄の下に出し、写真の欄を選ぶ。413 は「写真は5MBまでです」', async () => {
      vi.mocked(reviewsApi.createReview).mockRejectedValueOnce(
        new ApiError({
          status: 400,
          code: 'VALIDATION_FAILED',
          detail: '入力',
          errors: { photo: ['写真は JPEG、PNG、WebP のどれかにしてください'] },
        }),
      )
      const { u, onClose } = setup()
      await fill(u)
      await u.upload(photoInput(), jpeg())
      await u.click(submit())
      const button = screen.getByRole('button', { name: '写真を変える' })
      expect(button).toHaveAccessibleDescription('写真は JPEG、PNG、WebP のどれかにしてください')
      await waitFor(() => expect(button).toHaveFocus())
      expect(onClose).not.toHaveBeenCalled()

      // 取り次ぎが ProblemDetail でない形で 413 を返しても、写真の欄に出す
      vi.mocked(reviewsApi.createReview).mockRejectedValueOnce(new ApiError({ status: 413, code: 'UNKNOWN', detail: '処理できませんでした' }))
      await u.click(submit())
      expect(button).toHaveAccessibleDescription('写真は5MBまでです')
      // 写真を選び直したら、サーバーの理由は消す
      await u.upload(photoInput(), jpeg())
      expect(screen.queryByText('写真は5MBまでです')).not.toBeInTheDocument()
    })

    it('RV-17 写真を送っていて 503 なら「写真を保存できませんでした」。写真がなければ「投稿できませんでした」', async () => {
      const unavailable = new ApiError({ status: 503, code: 'SERVICE_UNAVAILABLE', detail: 'ただいま', errorId: 'e9' })
      vi.mocked(reviewsApi.createReview).mockRejectedValue(unavailable)
      const { u } = setup()
      await fill(u)
      await u.click(submit())
      expect(screen.getByRole('alert')).toHaveTextContent('投稿できませんでした。もう一度お試しください（エラー番号：e9）')

      await u.upload(photoInput(), jpeg())
      await u.click(submit())
      expect(screen.getByRole('alert')).toHaveTextContent('写真を保存できませんでした。もう一度お試しください（エラー番号：e9）')
      // 入力した内容は残す
      expect(body()).toHaveValue('面白かった')
      expect(screen.getByRole('img', { name: '写真の下見' })).toBeInTheDocument()
    })

    it('RV-18 中の部品から伝わってきた cancel では閉じず、破棄も確かめない。ダイアログ自身の Esc は今までどおり（#76）', async () => {
      const { u, onClose } = setup()
      photoInput().dispatchEvent(new Event('cancel', { bubbles: true }))
      body().dispatchEvent(new Event('cancel', { bubbles: true }))
      await u.type(title(), '本')
      body().dispatchEvent(new Event('cancel', { bubbles: true }))
      expect(reviewDialog().open).toBe(true)
      expect(onClose).not.toHaveBeenCalled()
      expect(screen.queryByText('入力した内容を破棄しますか？')).not.toBeInTheDocument()

      pressEscape(reviewDialog())
      expect(await screen.findByText('入力した内容を破棄しますか？')).toBeInTheDocument()
    })
  })
})
