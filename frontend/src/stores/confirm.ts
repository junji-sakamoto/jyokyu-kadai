import { defineStore } from 'pinia'
import { ref } from 'vue'

/** S-8 確認ダイアログで出すもの（docs/画面設計.md 12.1） */
export interface ConfirmRequest {
  message: string
  /** 進むボタンの文字（「削除する」「破棄する」など） */
  okLabel: string
  /** 進むボタンを赤くする（取り消せない操作） */
  danger?: boolean
}

/**
 * S-8 確認ダイアログ（#49）。部品は App.vue に1つだけ置き、どの画面からも ask で開く。
 * 例：if (await confirm.ask({ message: '…', okLabel: '削除する', danger: true })) { … }
 */
export const useConfirmStore = defineStore('confirm', () => {
  /** 今開いているもの（閉じているときは null） */
  const request = ref<ConfirmRequest | null>(null)
  let resolve: ((ok: boolean) => void) | null = null

  /** 確認ダイアログを開き、「進む」なら true、「キャンセル」や Esc なら false を返す */
  function ask(next: ConfirmRequest): Promise<boolean> {
    // 前のものが開いたままなら、キャンセルとして終える（ふつうは起きない）
    resolve?.(false)
    request.value = next
    return new Promise<boolean>((done) => {
      resolve = done
    })
  }

  /** 答えを返して閉じる（ConfirmDialog.vue が呼ぶ） */
  function answer(ok: boolean): void {
    const done = resolve
    resolve = null
    request.value = null
    done?.(ok)
  }

  return { request, ask, answer }
})
