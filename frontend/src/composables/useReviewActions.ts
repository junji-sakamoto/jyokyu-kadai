import { reactive, ref } from 'vue'
import type { HelpfulState } from '@/api/helpfuls'
import { changeStatus, deleteReview, type Review } from '@/api/reviews'
import { useConfirmStore } from '@/stores/confirm'
import { useToastStore } from '@/stores/toast'

/** S-9 を開いているときの中身（review が null なら作る形） */
export interface DialogTarget {
  review: Review | null
}

/**
 * 自分のレビューのボタン（読了にする・読書中に戻す、編集、削除）と S-9 の動き（#49）。
 * S-3 と S-4 で同じ動きなので、ここにまとめる。一覧の書きかえ方は画面ごとに違うので、呼ぶ側が決める
 * （docs/画面設計.md 7章・12章、docs/機能定義書/02_読書レビューとタイムライン.md UC-3〜UC-6）
 */
export function useReviewActions(handlers: {
  /** 投稿できたとき（S-3 は一番上に足す） */
  created?: (review: Review) => void
  /** 直した・ステータスを変えたとき（その1件を書きかえる。並び順は変えない） */
  replaced: (review: Review) => void
  /** 消したとき（S-3 は一覧から外す、S-4 はタイムラインへ移る） */
  removed: (review: Review) => void
  /** ほかの人が消していたと分かったとき（なければ removed と同じ。S-4 は「見つかりません」にする。#61） */
  gone?: (review: Review) => void
}) {
  const toast = useToastStore()
  const confirm = useConfirmStore()

  /** 開いている S-9（閉じているときは null） */
  const dialog = ref<DialogTarget | null>(null)
  /** 送っているあいだのレビューの id（そのレビューのボタンを押せなくする） */
  const pending = reactive(new Set<string>())

  function openCreate(): void {
    dialog.value = { review: null }
  }

  function openEdit(review: Review): void {
    dialog.value = { review }
  }

  function closeDialog(): void {
    dialog.value = null
  }

  /** S-9 で投稿・保存できたとき */
  function onSaved(review: Review): void {
    if (dialog.value?.review) handlers.replaced(review)
    else handlers.created?.(review)
  }

  /** 読了にする・読書中に戻す。確かめずにすぐ送る（もう一度押せば戻せるため） */
  async function toggleStatus(review: Review): Promise<void> {
    if (pending.has(review.id)) return
    const next = review.status === 'READING' ? 'FINISHED' : 'READING'
    pending.add(review.id)
    try {
      const updated = await changeStatus(review.id, next)
      handlers.replaced(updated)
      toast.show(
        next === 'FINISHED' ? `『${updated.bookTitle}』を読了にしました` : `『${updated.bookTitle}』を読書中に戻しました`,
      )
    } catch {
      // 札は元のまま（書きかえない）
      toast.show('ステータスを変えられませんでした。もう一度お試しください', true)
    } finally {
      pending.delete(review.id)
    }
  }

  /** S-8 で確かめてから消す */
  async function remove(review: Review): Promise<void> {
    if (pending.has(review.id)) return
    const ok = await confirm.ask({
      message: 'このレビューを削除しますか？ 返信と写真も消え、元に戻せません。',
      okLabel: '削除する',
      danger: true,
    })
    if (!ok) return
    pending.add(review.id)
    try {
      await deleteReview(review.id)
      handlers.removed(review)
      toast.show('レビューを削除しました')
    } catch {
      toast.show('削除できませんでした。もう一度お試しください', true)
    } finally {
      pending.delete(review.id)
    }
  }

  /** 参考になったを付けた・取り消したとき、返ってきた数でその1件を書きかえる（機能定義書 03 UC-7 の4。#61） */
  function helpfulChanged(review: Review, state: HelpfulState): void {
    handlers.replaced({ ...review, ...state })
  }

  /** 参考になったを押したら、レビューが消されていた（お知らせは HelpfulButton が出す。機能定義書 03 5章） */
  function gone(review: Review): void {
    const handle = handlers.gone ?? handlers.removed
    handle(review)
  }

  return { dialog, pending, openCreate, openEdit, closeDialog, onSaved, toggleStatus, remove, helpfulChanged, gone }
}
