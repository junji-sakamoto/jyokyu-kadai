<script setup lang="ts">
import { ref, watch } from 'vue'

/**
 * レビューの写真（docs/機能定義書/05_写真.md 4.4 F-53、docs/画面設計.md 7章・8章）。
 * - 一覧ではパソコンで右に小さく、スマートフォンでは感想の上に横いっぱいに出す。detail（S-4）では列の幅いっぱい
 * - 代わりの文字（alt）は「『書籍名』の写真」
 * - URL の期限切れなどで読み込めなければ、薄い色の枠と「写真を読み込めませんでした」を出す（05 5章）。
 *   画面を読み込み直せば、サーバーが新しい URL を渡す
 */
const props = withDefaults(defineProps<{ url: string; bookTitle: string; detail?: boolean }>(), { detail: false })

const failed = ref(false)
watch(
  () => props.url,
  () => {
    failed.value = false
  },
)
</script>

<template>
  <div class="review-photo" :class="{ 'review-photo-detail': detail }">
    <img
      v-if="!failed"
      :src="url"
      :alt="`『${bookTitle}』の写真`"
      :loading="detail ? undefined : 'lazy'"
      @error="failed = true"
    />
    <p v-else class="review-photo-failed">写真を読み込めませんでした</p>
  </div>
</template>
