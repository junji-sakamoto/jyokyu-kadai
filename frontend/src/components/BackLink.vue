<script setup lang="ts">
import { useRouter } from 'vue-router'

/**
 * 「← 戻る」（docs/画面設計.md 4章）。ひとつ前の画面に戻る。
 * ひとつ前の画面がないとき（URL を直接開いたときなど）は、タイムライン（S-3）へ移る。
 * vue-router は、アプリの中で移ってきたとき、ひとつ前の画面を history.state.back に残す
 */
const router = useRouter()

function goBack(): void {
  const state = window.history.state as { back?: unknown } | null
  if (typeof state?.back === 'string') router.back()
  else void router.push({ name: 'home' })
}
</script>

<template>
  <button type="button" class="back-link" @click="goBack">← 戻る</button>
</template>
