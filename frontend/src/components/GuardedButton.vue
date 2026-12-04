<script setup lang="ts">
import { useId } from 'vue'
import { useToastStore } from '@/stores/toast'

/**
 * 押せないときに理由を出すボタン（docs/画面設計.md 13章。画面モックの guardedButton と同じ）。
 * - reason が空でなければ押せない。マウスを重ねると理由を出す（押せないボタンにはマウスの合図が届かないので、包んだ span に付ける）
 * - 押せないボタンを押そうとしたら、お知らせで理由を出し、blocked を知らせる（親は各欄の下にエラーを出す。スマートフォン向け）
 * - 読み上げソフトには、見えない説明文で理由を伝える
 * - busy（送っているあいだ）も押せない。このときは理由を出さない（二度押しの防止）
 */
const props = withDefaults(defineProps<{ label: string; reason: string; busy?: boolean }>(), { busy: false })
const emit = defineEmits<{ click: []; blocked: [] }>()

const toast = useToastStore()
const reasonId = useId()

function onClick(): void {
  if (props.busy) return
  if (props.reason) {
    toast.show(props.reason, true)
    emit('blocked')
    return
  }
  emit('click')
}
</script>

<template>
  <span class="guard" :title="reason || undefined" @click="onClick">
    <button
      type="button"
      class="button button-primary"
      :disabled="Boolean(reason) || busy"
      :aria-describedby="reason ? reasonId : undefined"
    >
      {{ label }}
    </button>
    <span :id="reasonId" class="visually-hidden">{{ reason }}</span>
  </span>
</template>
