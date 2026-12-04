<script setup lang="ts">
import { nextTick, useTemplateRef, watch } from 'vue'
import { useConfirmStore } from '@/stores/confirm'

/**
 * S-8 確認ダイアログ（docs/画面設計.md 12.1）。App.vue に1つだけ置く。開くのは stores/confirm.ts の ask。
 * - うっかり Enter を押しても進まないように、最初は「キャンセル」を選んだ状態で開く
 * - Esc はキャンセルと同じ（<dialog> が閉じて close の合図を出す）
 * - 閉じたら、開く前に選んでいた部品へフォーカスを戻す（画面設計 4章）
 */
const confirm = useConfirmStore()
const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const cancelButton = useTemplateRef<HTMLButtonElement>('cancelButton')

let accepted = false
let opener: HTMLElement | null = null

watch(
  () => confirm.request,
  async (request) => {
    if (!request) return
    accepted = false
    await nextTick()
    const el = dialog.value
    if (!el) return
    if (!el.open) {
      opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
      el.showModal()
    }
    cancelButton.value?.focus()
  },
)

function ok(): void {
  accepted = true
  dialog.value?.close()
}

function cancel(): void {
  dialog.value?.close()
}

function onClose(): void {
  const result = accepted
  accepted = false
  confirm.answer(result)
  const back = opener
  opener = null
  if (back?.isConnected) back.focus()
}
</script>

<template>
  <dialog ref="dialog" class="dialog" aria-labelledby="confirm-message" @close="onClose">
    <p id="confirm-message">{{ confirm.request?.message }}</p>
    <div class="dialog-buttons">
      <button ref="cancelButton" type="button" class="button" @click="cancel">キャンセル</button>
      <button type="button" class="button" :class="confirm.request?.danger ? 'button-danger' : 'button-primary'" @click="ok">
        {{ confirm.request?.okLabel }}
      </button>
    </div>
  </dialog>
</template>
