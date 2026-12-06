// レビューの写真（docs/テスト設計/05_画面の部品.md PH-01〜03。根拠：機能定義書 05 4.4・5章、画面設計 7章・8章）
import { fireEvent, render, screen } from '@testing-library/vue'
import { describe, expect, it } from 'vitest'
import ReviewPhoto from '../ReviewPhoto.vue'

describe('ReviewPhoto', () => {
  it('PH-01 代わりの文字は「『書籍名』の写真」。一覧では後から読み込む', () => {
    render(ReviewPhoto, { props: { url: 'https://s3.example/a.jpg', bookTitle: '星の王子さま' } })
    const img = screen.getByRole('img', { name: '『星の王子さま』の写真' })
    expect(img).toHaveAttribute('src', 'https://s3.example/a.jpg')
    expect(img).toHaveAttribute('loading', 'lazy')
  })

  it('PH-02 詳細（detail）では大きく出す形にし、すぐ読み込む', () => {
    const { container } = render(ReviewPhoto, { props: { url: 'https://s3.example/a.jpg', bookTitle: '本', detail: true } })
    expect(container.querySelector('.review-photo-detail')).not.toBeNull()
    expect(screen.getByRole('img')).not.toHaveAttribute('loading')
  })

  it('PH-03 読み込めなければ「写真を読み込めませんでした」の枠を出す。URL が変われば、もう一度読み込む', async () => {
    const { rerender } = render(ReviewPhoto, { props: { url: 'https://s3.example/old.jpg', bookTitle: '本' } })
    await fireEvent.error(screen.getByRole('img'))
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(screen.getByText('写真を読み込めませんでした')).toBeInTheDocument()
    await rerender({ url: 'https://s3.example/new.jpg', bookTitle: '本' })
    expect(screen.getByRole('img', { name: '『本』の写真' })).toHaveAttribute('src', 'https://s3.example/new.jpg')
  })
})
