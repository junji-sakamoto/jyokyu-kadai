<script setup lang="ts">
import { computed, ref } from 'vue'
import { ApiError } from '@/api/client'
import { markHelpful, unmarkHelpful, type HelpfulState } from '@/api/helpfuls'
import { useToastStore } from '@/stores/toast'

/**
 * 「👍 参考になった N」のボタン（ほかの人のレビューだけ。docs/機能定義書/03_参考になった.md UC-7、4.3）。
 *
 * 返事を待たずに画面を先に変え、返ってきた数を親に知らせて合わせる。失敗したら押す前に戻す。
 * 仮の値（optimistic）は送っているあいだだけ持ち、それ以外は親から受け取った値をそのまま出す
 * （自分で写しを持たないので、親の値とずれない）。
 * 返事が来るまでは押しても送らない（素早く何度も押して数がずれるのを防ぐ）。disabled にすると
 * フォーカスが外れてキーボードの人が迷うので、aria-disabled にする
 */
const props = defineProps<{ reviewId: string; count: number; byMe: boolean }>()
const emit = defineEmits<{ update: [state: HelpfulState]; gone: [] }>()

const toast = useToastStore()
const optimistic = ref<HelpfulState | null>(null)

const shown = computed<HelpfulState>(() => optimistic.value ?? { helpfulCount: props.count, helpfulByMe: props.byMe })
/**
 * 読み上げの名前は、付けても付けなくても同じにする。付けたかは aria-pressed で伝える
 * （押した状態で切りかわるボタンは名前を変えない。WAI-ARIA の書き方の手本。#69）
 */
const label = computed(() => `参考になった ${shown.value.helpfulCount}件`)

async function toggle(): Promise<void> {
  if (optimistic.value) return
  const marking = !props.byMe
  optimistic.value = { helpfulCount: Math.max(0, props.count + (marking ? 1 : -1)), helpfulByMe: marking }
  try {
    const state = await (marking ? markHelpful(props.reviewId) : unmarkHelpful(props.reviewId))
    emit('update', state)
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      toast.show('このレビューは削除されました', true)
      emit('gone')
    } else {
      toast.show(
        marking
          ? '参考になったを付けられませんでした。もう一度お試しください'
          : '参考になったを取り消せませんでした。もう一度お試しください',
        true,
      )
    }
  } finally {
    optimistic.value = null
  }
}
</script>

<template>
  <button
    type="button"
    class="action"
    :class="{ on: shown.helpfulByMe }"
    :aria-pressed="shown.helpfulByMe"
    :aria-disabled="optimistic !== null"
    :aria-label="label"
    @click="toggle"
  >
    <span aria-hidden="true">👍</span> 参考になった {{ shown.helpfulCount }}
  </button>
</template>
