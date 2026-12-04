<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'

/**
 * ラベル・入力欄・そのすぐ下のエラーをまとめた部品（docs/画面設計.md 13章）。
 * エラーは入力欄と結び付け（aria-invalid、aria-describedby）、読み上げソフトにも伝わるようにする（非機能要件 5章）。
 */
const props = defineProps<{
  id: string
  label: string
  type?: 'text' | 'email' | 'password'
  autocomplete?: string
  error?: string
  /**
   * 必須の欄（S-9。#49）。ラベルの横に「必須」と出し、入力欄に required を付ける。
   * 印は読み上げの名前に入れず（「書籍名必須」と続けて読まれるため）、required で「必須」と伝える（#51）
   */
  required?: boolean
}>()
const model = defineModel<string>({ required: true })

const input = useTemplateRef<HTMLInputElement>('input')
const errorId = computed(() => `${props.id}-error`)

/** 親から、この欄を選んだ状態にする（最初のエラーの欄へ移すときなど） */
function focus(): void {
  input.value?.focus()
}
defineExpose({ focus })
</script>

<template>
  <div class="field">
    <label :for="id">{{ label }}<span v-if="required" class="required" aria-hidden="true">必須</span></label>
    <input
      :id="id"
      ref="input"
      v-model="model"
      class="input"
      :type="type ?? 'text'"
      :autocomplete="autocomplete"
      :required="required || undefined"
      :aria-invalid="error ? 'true' : undefined"
      :aria-describedby="error ? errorId : undefined"
    />
    <p v-if="error" :id="errorId" class="field-error">{{ error }}</p>
  </div>
</template>
