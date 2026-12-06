<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref, useTemplateRef, watch } from 'vue'
import { ApiError } from '@/api/client'
import { createReview, updateReview, type ReadingStatus, type Review, type ReviewInput } from '@/api/reviews'
import GuardedButton from '@/components/GuardedButton.vue'
import PhotoField, { type PhotoChoice } from '@/components/PhotoField.vue'
import StarInput from '@/components/StarInput.vue'
import TextField from '@/components/TextField.vue'
import { useConfirmStore } from '@/stores/confirm'
import { useToastStore } from '@/stores/toast'
import { countChars } from '@/utils/text'
import { PHOTO_SIZE_MESSAGE } from '@/validation/photo'
import { BODY_MAX, BODY_WARN, validateReview, type ReviewErrors, type ReviewForm } from '@/validation/review'

/**
 * S-9 レビューのダイアログ（docs/画面設計.md 12.2）。
 * review を渡すと編集の形、渡さないと作る形で開く。親が v-if で置くと開き、閉じたら close を知らせる。
 * 投稿・保存できたら saved で、サーバーが返したレビューを知らせる。
 * 写真は PhotoField で選び、レビューと一緒に送る（docs/機能定義書/05_写真.md。#73）
 */
const props = defineProps<{ review?: Review | null }>()
const emit = defineEmits<{ saved: [review: Review]; close: [] }>()

const confirm = useConfirmStore()
const toast = useToastStore()

const editing = computed(() => Boolean(props.review))

function initialForm(): ReviewForm {
  const r = props.review
  return r
    ? { bookTitle: r.bookTitle, author: r.author ?? '', status: r.status, rating: r.rating, body: r.body }
    : { bookTitle: '', author: '', status: 'READING', rating: 0, body: '' }
}

const initial = initialForm()
const form = reactive<ReviewForm>(initialForm())
const errors = ref<ReviewErrors>({})
/** 押そうとしたあとは、直すたびに文言を出し直す */
const showErrors = ref(false)
const formError = ref('')
const submitting = ref(false)

/** 写真をどうするか。開いたときは「今のまま」 */
const photo = ref<PhotoChoice>({ kind: 'keep' })
/** サーバーが返した写真の問題（写真を選び直したら消す） */
const photoError = ref('')
watch(photo, () => {
  photoError.value = ''
})

/** 欄の並び順（押せない理由と、最初のエラーの欄を選ぶため） */
const ORDER: (keyof ReviewForm)[] = ['bookTitle', 'author', 'status', 'rating', 'body']

/** 押せない理由（最初の問題の文言。なければ空） */
const reason = computed(() => {
  const found = validateReview(form)
  const first = ORDER.find((key) => found[key])
  return first ? (found[first] ?? '') : ''
})

const dirty = computed(() => photo.value.kind !== 'keep' || ORDER.some((key) => form[key] !== initial[key]))

const remaining = computed(() => BODY_MAX - countChars(form.body))
const counterClass = computed(() => (remaining.value < 0 ? 'over' : remaining.value <= BODY_WARN ? 'warn' : ''))

watch(form, () => {
  if (showErrors.value) errors.value = validateReview(form)
})

const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const fields = {
  bookTitle: useTemplateRef<InstanceType<typeof TextField>>('bookTitle'),
  author: useTemplateRef<InstanceType<typeof TextField>>('author'),
  status: useTemplateRef<HTMLInputElement>('status'),
  rating: useTemplateRef<InstanceType<typeof StarInput>>('rating'),
  body: useTemplateRef<HTMLTextAreaElement>('body'),
}
const photoField = useTemplateRef<InstanceType<typeof PhotoField>>('photoField')
let opener: HTMLElement | null = null

// 開き、書籍名を選んだ状態にする
onMounted(async () => {
  opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
  dialog.value?.showModal()
  await nextTick()
  fields.bookTitle.value?.focus()
})

/** 問題のある最初の欄を選んだ状態にする（docs/画面設計.md 13章） */
async function focusFirstError(): Promise<void> {
  await nextTick()
  const first = ORDER.find((key) => errors.value[key])
  if (first) fields[first].value?.focus()
  else if (photoError.value) photoField.value?.focus()
}

/** 押せないボタンを押そうとしたら、各欄の下にもエラーを出す */
function onBlocked(): void {
  showErrors.value = true
  errors.value = validateReview(form)
  void focusFirstError()
}

async function submit(): Promise<void> {
  formError.value = ''
  const input: ReviewInput = {
    bookTitle: form.bookTitle.trim(),
    author: form.author.trim(),
    status: form.status as ReadingStatus,
    rating: form.rating,
    body: form.body.trim(),
  }
  // 写真は、変えるときだけ送る（変えないときは、どちらも送らない。05 4.3）
  if (photo.value.kind === 'new') input.photo = photo.value.file
  if (photo.value.kind === 'remove') input.removePhoto = true
  submitting.value = true
  try {
    const saved = props.review ? await updateReview(props.review.id, input) : await createReview(input)
    toast.show(editing.value ? 'レビューを保存しました' : 'レビューを投稿しました')
    emit('saved', saved)
    close()
  } catch (e) {
    if (e instanceof ApiError && e.status === 413) {
      // 写真が大きすぎる（途中の取り次ぎが ProblemDetail でない形で返すこともあるので、ステータスで見る）
      photoError.value = PHOTO_SIZE_MESSAGE
      photoField.value?.focus()
    } else if (e instanceof ApiError && [...ORDER, 'photo'].some((key) => e.errors[key]?.length)) {
      // サーバーの項目ごとのエラーを、その欄の下に出す
      errors.value = Object.fromEntries(
        ORDER.filter((key) => e.errors[key]?.length).map((key) => [key, e.errors[key]?.[0]]),
      ) as ReviewErrors
      photoError.value = e.errors.photo?.[0] ?? ''
      await focusFirstError()
    } else {
      formError.value = failureMessage(e, Boolean(input.photo))
    }
  } finally {
    submitting.value = false
  }
}

/** ダイアログの中に出す文言。写真を送っていて S3 に保存できなかったときは、写真のことだと分かるようにする（05 5章） */
function failureMessage(e: unknown, sentPhoto: boolean): string {
  const base =
    sentPhoto && e instanceof ApiError && e.code === 'SERVICE_UNAVAILABLE'
      ? '写真を保存できませんでした。もう一度お試しください'
      : editing.value
        ? '保存できませんでした。もう一度お試しください'
        : '投稿できませんでした。もう一度お試しください'
  return e instanceof ApiError && e.errorId ? `${base}（エラー番号：${e.errorId}）` : base
}

function close(): void {
  dialog.value?.close()
}

/** キャンセル・Esc：書き換えていたら S-8 で確かめる。送っているあいだは閉じない */
async function cancel(): Promise<void> {
  if (submitting.value) return
  if (dirty.value) {
    const ok = await confirm.ask({ message: '入力した内容を破棄しますか？', okLabel: '破棄する', danger: true })
    if (!ok) return
  }
  close()
}

function onClose(): void {
  emit('close')
  const back = opener
  opener = null
  if (back?.isConnected) back.focus()
}
</script>

<template>
  <!-- Esc の cancel は、ダイアログ自身の合図だけを受け取る（中の入力欄から伝わってきたものは使わない。#76） -->
  <dialog
    ref="dialog"
    class="dialog dialog-wide"
    aria-labelledby="review-dialog-title"
    @cancel.self.prevent="cancel"
    @close="onClose"
  >
    <h2 id="review-dialog-title">{{ editing ? 'レビューを編集' : 'レビューを書く' }}</h2>

    <TextField
      id="review-book-title"
      ref="bookTitle"
      v-model="form.bookTitle"
      label="書籍名"
      autocomplete="off"
      required
      :error="errors.bookTitle"
    />
    <TextField id="review-author" ref="author" v-model="form.author" label="著者" autocomplete="off" :error="errors.author" />

    <div class="field">
      <!-- ラジオボタンに required を付けると、選ぶ前から「無効」と読まれるので、まとまりに必須を付ける（#51） -->
      <fieldset role="radiogroup" aria-required="true">
        <legend>ステータス<span class="required" aria-hidden="true">必須</span></legend>
        <div class="radio-row">
          <label>
            <input
              ref="status"
              v-model="form.status"
              type="radio"
              name="review-status"
              value="READING"
              :aria-invalid="errors.status ? 'true' : undefined"
              :aria-describedby="errors.status ? 'review-status-error' : undefined"
            />読書中
          </label>
          <label>
            <input
              v-model="form.status"
              type="radio"
              name="review-status"
              value="FINISHED"
              :aria-invalid="errors.status ? 'true' : undefined"
              :aria-describedby="errors.status ? 'review-status-error' : undefined"
            />読了
          </label>
        </div>
      </fieldset>
      <p v-if="errors.status" id="review-status-error" class="field-error">{{ errors.status }}</p>
    </div>

    <div class="field">
      <fieldset role="radiogroup" aria-required="true">
        <legend>星評価<span class="required" aria-hidden="true">必須</span></legend>
        <StarInput ref="rating" v-model="form.rating" :error="errors.rating" error-id="review-rating-error" />
      </fieldset>
      <p v-if="errors.rating" id="review-rating-error" class="field-error">{{ errors.rating }}</p>
    </div>

    <div class="field">
      <label for="review-body">感想<span class="required" aria-hidden="true">必須</span></label>
      <textarea
        id="review-body"
        ref="body"
        v-model="form.body"
        class="textarea"
        rows="6"
        required
        :aria-invalid="errors.body ? 'true' : undefined"
        :aria-describedby="errors.body ? 'review-body-error review-body-counter' : 'review-body-counter'"
      ></textarea>
      <p v-if="errors.body" id="review-body-error" class="field-error">{{ errors.body }}</p>
    </div>
    <div class="form-actions">
      <span id="review-body-counter" class="counter" :class="counterClass">残り {{ remaining }}</span>
    </div>

    <PhotoField
      id="review-photo"
      ref="photoField"
      v-model="photo"
      :current-url="review?.photoUrl ?? null"
      :error="photoError"
    />

    <p v-if="formError" class="form-error" role="alert">{{ formError }}</p>

    <div class="dialog-buttons">
      <button type="button" class="button" :disabled="submitting" @click="cancel">キャンセル</button>
      <GuardedButton
        :label="editing ? '保存' : '投稿する'"
        :reason="reason"
        :busy="submitting"
        @click="submit"
        @blocked="onBlocked"
      />
    </div>
  </dialog>
</template>
