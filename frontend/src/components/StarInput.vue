<script setup lang="ts">
import { useId, useTemplateRef } from 'vue'

/**
 * 星評価の入力（docs/画面設計.md 12.2）。5つのラジオボタンを星の形に見せる。
 * - 星を押す、または矢印キーで選ぶ（ラジオボタンの決まりの動き）
 * - それぞれの読み上げの名前は「星1つ」〜「星5つ」。選んだ数を「星4つ」と文字でも出す（0 は「未選択」）
 */
const props = defineProps<{ error?: string; errorId?: string }>()
/** 0 は未選択 */
const model = defineModel<number>({ required: true })

const name = useId()
const group = useTemplateRef<HTMLDivElement>('group')

/** 親から選んだ状態にする（最初のエラーの欄へ移すとき）。選んでいる星、なければ1つ目 */
function focus(): void {
  const inputs = group.value?.querySelectorAll<HTMLInputElement>('input') ?? []
  const target = Array.from(inputs).find((input) => input.checked) ?? inputs[0]
  target?.focus()
}
defineExpose({ focus })
</script>

<template>
  <div ref="group" class="star-input">
    <template v-for="n in 5" :key="n">
      <input
        :id="`${name}-${n}`"
        type="radio"
        :name="name"
        :value="n"
        :checked="model === n"
        :aria-invalid="props.error ? 'true' : undefined"
        :aria-describedby="props.error ? props.errorId : undefined"
        @change="model = n"
      />
      <label :for="`${name}-${n}`" :title="`星${n}つ`" :class="{ on: n <= model }">
        <span aria-hidden="true">★</span>
        <span class="visually-hidden">星{{ n }}つ</span>
      </label>
    </template>
    <span class="stars-text" aria-hidden="true">{{ model ? `星${model}つ` : '未選択' }}</span>
  </div>
</template>
