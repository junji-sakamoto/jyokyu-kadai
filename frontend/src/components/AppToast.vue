<script setup lang="ts">
import { onUnmounted, useTemplateRef, watch } from 'vue'
import { TOAST_MS, useToastStore } from '@/stores/toast'

/**
 * お知らせ（トースト）。画面の下に数秒だけ出す（docs/画面設計.md 4章）。
 * popover にして、ダイアログ（<dialog>）を開いているときも前に出す（画面モックで見つけたこと。#18）。
 */
const toast = useToastStore()
const el = useTemplateRef<HTMLDivElement>('el')
let timer: ReturnType<typeof setTimeout> | undefined

function hide(): void {
  if (el.value?.matches(':popover-open')) el.value.hidePopover()
}

watch(
  () => toast.seq,
  () => {
    if (!el.value || !toast.message) return
    // 出し直すと、あとから開いたダイアログよりも前に出る
    hide()
    el.value.showPopover()
    clearTimeout(timer)
    timer = setTimeout(() => {
      hide()
      toast.clear()
    }, TOAST_MS)
  },
)

onUnmounted(() => clearTimeout(timer))
</script>

<template>
  <div ref="el" class="toast" :class="{ error: toast.isError }" role="status" aria-live="polite" popover="manual">
    {{ toast.message }}
  </div>
</template>
