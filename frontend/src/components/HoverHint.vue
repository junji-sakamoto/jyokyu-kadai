<script setup lang="ts">
import { onBeforeUnmount, ref, useId } from 'vue'

/**
 * 吹き出し（docs/画面設計.md 4章。#122）。中のリンクにマウスを重ねたとき、またはキーボードで選んだとき、
 * 押すと何が起きるかを、リンクのすぐ上か下に出す。出す・出さないは見た目（main.css の .hover-hint）で決める。
 *
 * 中のリンクには、スロットで渡す describedby を aria-describedby に付けてもらう。読み上げでも同じ文が伝わる。
 *
 * WCAG 1.4.13 に合わせる：吹き出しの上にマウスを動かしても消えない（すき間なく包みの中に出す）、
 * Esc キーで消せる、時間では消えない。Esc で消したあとは、マウスも選択も離れたら元に戻す。
 *
 * placement：吹き出しを出す側。次にマウスを動かしそうな所をふさがないように選ぶ
 * （ユーザー名はすぐ下に書籍名があるので above、書籍名は below）
 */
withDefaults(defineProps<{ text: string; placement?: 'above' | 'below' }>(), { placement: 'below' })

const id = useId()
const dismissed = ref(false)
let hovered = false
let focused = false

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') dismissed.value = true
}

function update(): void {
  if (hovered || focused) {
    document.addEventListener('keydown', onKeydown)
  } else {
    document.removeEventListener('keydown', onKeydown)
    dismissed.value = false
  }
}

function setHovered(value: boolean): void {
  hovered = value
  update()
}

function setFocused(value: boolean): void {
  focused = value
  update()
}

onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown))
</script>

<template>
  <span
    class="hover-hint"
    :class="{ 'hover-hint-above': placement === 'above', 'hover-hint-dismissed': dismissed }"
    @mouseenter="setHovered(true)"
    @mouseleave="setHovered(false)"
    @focusin="setFocused(true)"
    @focusout="setFocused(false)"
  >
    <slot :describedby="id" />
    <span :id="id" role="tooltip" class="hover-hint-text">{{ text }}</span>
  </span>
</template>
