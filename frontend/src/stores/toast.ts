import { defineStore } from 'pinia'
import { ref } from 'vue'

/** お知らせ（トースト）を出している時間 */
export const TOAST_MS = 2800

/** お知らせ（画面の下に数秒だけ出す。docs/画面設計.md 4章） */
export const useToastStore = defineStore('toast', () => {
  const message = ref('')
  const isError = ref(false)
  /** 同じ文言を続けて出したときも、出し直すための番号 */
  const seq = ref(0)

  function show(text: string, error = false): void {
    message.value = text
    isError.value = error
    seq.value += 1
  }

  function clear(): void {
    message.value = ''
  }

  return { message, isError, seq, show, clear }
})
