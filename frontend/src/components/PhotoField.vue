<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import { PHOTO_TYPES, validatePhoto } from '@/validation/photo'

/**
 * どの写真にするか。keep：今のまま（作る形では写真なし）、new：選んだファイルにする、remove：今の写真を外す
 * （docs/機能定義書/05_写真.md 4.3）
 */
export type PhotoChoice = { kind: 'keep' } | { kind: 'new'; file: File } | { kind: 'remove' }

/**
 * S-9 の写真の欄（docs/画面設計.md 12.2、機能定義書 05 4.5 F-54）。
 * - 「写真を選ぶ」で端末の写真を1枚選ぶ。形式と大きさを確かめ、問題がなければ下見を出し、ボタンは「写真を変える」になる
 * - 下見はブラウザの中だけで作る URL（createObjectURL）で出し、サーバーには送らない。要らなくなったら放す
 * - 「×」で外す。編集の形では、今の写真（currentUrl）を下見に出して開く
 * - 問題のあるファイルは付けず、欄の下に理由を出す。error はサーバーが返した理由
 */
const props = defineProps<{ id: string; currentUrl: string | null; error?: string }>()
const model = defineModel<PhotoChoice>({ required: true })

const input = useTemplateRef<HTMLInputElement>('input')
const button = useTemplateRef<HTMLButtonElement>('button')
/** 画面で見つけた問題（選んだファイルが JPEG・PNG・WebP でない、5MB を超える） */
const localError = ref('')
const shownError = computed(() => localError.value || props.error || '')
const errorId = computed(() => `${props.id}-error`)

/** 選んだファイルの下見の URL。ファイルが変わったら、前の URL を放す */
const objectUrl = ref<string | null>(null)
function release(): void {
  if (objectUrl.value) URL.revokeObjectURL(objectUrl.value)
  objectUrl.value = null
}
watch(
  model,
  (choice) => {
    release()
    if (choice.kind === 'new') objectUrl.value = URL.createObjectURL(choice.file)
  },
  { immediate: true },
)
onBeforeUnmount(release)

const previewUrl = computed(() => objectUrl.value ?? (model.value.kind === 'keep' ? props.currentUrl : null))

function choose(): void {
  input.value?.click()
}

function onChange(): void {
  const file = input.value?.files?.[0]
  // 同じファイルを選び直しても change が届くように、空にしておく
  if (input.value) input.value.value = ''
  if (!file) return
  const problem = validatePhoto(file)
  if (problem) {
    localError.value = problem
    return
  }
  localError.value = ''
  model.value = { kind: 'new', file }
}

/** 「×」：今の写真があれば外す印にし、なければ（作る形・選んだだけ）写真なしに戻す */
function remove(): void {
  localError.value = ''
  model.value = props.currentUrl ? { kind: 'remove' } : { kind: 'keep' }
  button.value?.focus()
}

/** 親から、この欄を選んだ状態にする（サーバーが写真のエラーを返したときなど） */
function focus(): void {
  button.value?.focus()
}
defineExpose({ focus })
</script>

<template>
  <div class="field" role="group" :aria-labelledby="`${id}-label`">
    <p :id="`${id}-label`" class="field-label">写真</p>
    <div class="photo-field">
      <div v-if="previewUrl" class="photo-preview">
        <img :src="previewUrl" alt="写真の下見" />
        <button type="button" class="photo-remove" aria-label="写真を外す" @click="remove">×</button>
      </div>
      <button
        ref="button"
        type="button"
        class="button button-small"
        :aria-invalid="shownError ? 'true' : undefined"
        :aria-describedby="shownError ? errorId : undefined"
        @click="choose"
      >
        {{ previewUrl ? '写真を変える' : '写真を選ぶ' }}
      </button>
      <!--
        ファイルを選ぶ画面を閉じると、入力欄は cancel の合図を出し、それは外側へ伝わる。
        包んでいるダイアログが Esc と取りちがえないように、ここで止める（#76）
      -->
      <input
        :id="`${id}-input`"
        ref="input"
        type="file"
        hidden
        :accept="PHOTO_TYPES.join(',')"
        @change="onChange"
        @cancel.stop
      />
    </div>
    <p v-if="shownError" :id="errorId" class="field-error">{{ shownError }}</p>
  </div>
</template>
