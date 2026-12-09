<script setup lang="ts">
import { nextTick, onMounted, reactive, ref, useTemplateRef } from 'vue'
import { RouterLink } from 'vue-router'
import { ApiError } from '@/api/client'
import { deleteReply, fetchReplies, type Reply } from '@/api/replies'
import HoverHint from '@/components/HoverHint.vue'
import { useLoadMore } from '@/composables/useLoadMore'
import { useAuthStore } from '@/stores/auth'
import { useConfirmStore } from '@/stores/confirm'
import { useToastStore } from '@/stores/toast'
import { formatDateTime, formatRelative } from '@/utils/datetime'
import { profileHint } from '@/utils/hints'

/**
 * 返信の一覧（S-4。docs/画面設計.md 8章、docs/機能定義書/04_返信.md 4.2・4.3。#65）。
 * 古い順に20件出し、下までスクロールすると次の20件を足す。続きがなくなっても何も出さない（画面設計 4章）。
 * 自分の返信にだけ「削除」を出し、S-8 で確かめてから消す。消したら新しい返信数を親に知らせる。
 *
 * 表示名と @ID は、押すとその人の S-5 を開くリンクにする（機能定義書 06 4.6）。
 */
const props = defineProps<{ reviewId: string }>()
const emit = defineEmits<{ count: [replyCount: number]; gone: []; stale: [] }>()

const auth = useAuthStore()
const confirm = useConfirmStore()
const toast = useToastStore()

const state = ref<'loading' | 'ready' | 'error'>('loading')
const moreState = ref<'idle' | 'loading' | 'error'>('idle')
const replies = ref<Reply[]>([])
const nextCursor = ref<string | null>(null)
/** 消しているあいだの返信の id（その「削除」を押せなくする） */
const pending = reactive(new Set<string>())

const list = useTemplateRef<HTMLElement>('list')
const footer = useTemplateRef<HTMLElement>('footer')

/** 読めなかったとき、レビューが消されていたら（404）親に知らせる */
function isGone(error: unknown): boolean {
  if (!(error instanceof ApiError && error.status === 404)) return false
  emit('gone')
  return true
}

async function loadFirst(): Promise<void> {
  state.value = 'loading'
  try {
    const page = await fetchReplies(props.reviewId)
    replies.value = page.items
    nextCursor.value = page.nextCursor
    moreState.value = 'idle'
    state.value = 'ready'
  } catch (error) {
    if (!isGone(error)) state.value = 'error'
  }
}

async function loadMore(): Promise<void> {
  if (!nextCursor.value || moreState.value === 'loading') return
  moreState.value = 'loading'
  try {
    const page = await fetchReplies(props.reviewId, nextCursor.value)
    // 返信したものを先に足していたら、同じものを2回出さない
    const shown = new Set(replies.value.map((r) => r.id))
    replies.value.push(...page.items.filter((r) => !shown.has(r.id)))
    nextCursor.value = page.nextCursor
    moreState.value = 'idle'
  } catch (error) {
    if (!isGone(error)) moreState.value = 'error'
    return
  }
  recheck()
}

const { recheck } = useLoadMore(footer, () => {
  if (moreState.value === 'idle') void loadMore()
})

onMounted(() => {
  void loadFirst()
})

function retryMore(): void {
  moreState.value = 'idle'
  void loadMore()
}

/**
 * 返信できたものを一番下に足す（入力欄から呼ぶ）。
 * まだ続きがあるときは足さない（古い順なので、続きを読み終えたところに出てくる）
 */
function append(reply: Reply): void {
  if (state.value === 'ready' && nextCursor.value === null) replies.value.push(reply)
}
defineExpose({ append })

/**
 * 消したあと、押した「削除」がなくなるので、次の返信（なければ1つ前）へ、
 * 1件もなくなったら入力欄へフォーカスを移す（タイムラインと同じ考え方。#51）
 */
async function focusAfterRemoval(index: number): Promise<void> {
  await nextTick()
  if (document.activeElement && document.activeElement !== document.body) return
  const items = list.value?.querySelectorAll<HTMLElement>('article.reply') ?? []
  const target = items[Math.min(index, items.length - 1)] ?? document.getElementById('reply-body')
  target?.focus()
}

async function remove(reply: Reply): Promise<void> {
  if (pending.has(reply.id)) return
  const ok = await confirm.ask({ message: 'この返信を削除しますか？ 元に戻せません。', okLabel: '削除する', danger: true })
  if (!ok) return
  pending.add(reply.id)
  try {
    const { replyCount } = await deleteReply(reply.id)
    const index = replies.value.findIndex((r) => r.id === reply.id)
    replies.value = replies.value.filter((r) => r.id !== reply.id)
    emit('count', replyCount)
    toast.show('返信を削除しました')
    void focusAfterRemoval(index)
  } catch (error) {
    // 404：返信がほかで消されていたか、レビューごと消されていた。もう一度試しても消せないので、
    // 親に知らせてレビュー詳細を読み直してもらう（機能定義書 04 5章。#69）
    if (error instanceof ApiError && error.status === 404) {
      emit('stale')
      return
    }
    toast.show('削除できませんでした。もう一度お試しください', true)
  } finally {
    pending.delete(reply.id)
  }
}
</script>

<template>
  <section ref="list" class="card reply-list" aria-label="返信の一覧">
    <p v-if="state === 'loading'" class="list-footer" role="status">読み込み中…</p>
    <div v-else-if="state === 'error'" class="list-footer" role="alert">
      <p>返信を読み込めませんでした</p>
      <button type="button" class="button" @click="loadFirst">再読み込み</button>
    </div>
    <p v-else-if="replies.length === 0" class="empty">まだ返信はありません</p>
    <template v-else>
      <article v-for="reply in replies" :key="reply.id" class="reply" tabindex="-1">
        <div class="reply-head">
          <!-- 押すと、返信した人の S-5 を開く（F-67。#88） -->
          <HoverHint
            v-slot="{ describedby }"
            placement="above"
            :text="profileHint(reply.user.displayName, auth.user?.id === reply.user.id)"
          >
            <RouterLink
              :to="{ name: 'profile', params: { username: reply.user.username } }"
              class="user-name"
              :aria-describedby="describedby"
            >
              <span class="display-name">{{ reply.user.displayName }}</span>
              <span class="handle">@{{ reply.user.username }}</span>
            </RouterLink>
          </HoverHint>
          <span aria-hidden="true">・</span>
          <time :datetime="reply.createdAt" :title="formatDateTime(reply.createdAt)">{{
            formatRelative(reply.createdAt)
          }}</time>
          <button
            v-if="auth.user?.id === reply.user.id"
            type="button"
            class="button button-small text-danger"
            :disabled="pending.has(reply.id)"
            @click="remove(reply)"
          >
            削除
          </button>
        </div>
        <p class="reply-body">{{ reply.body }}</p>
      </article>
      <!-- 続きがなくなったら、下の端ごと消す（返信の一覧は、枠の終わりで最後とわかる） -->
      <div v-if="nextCursor !== null" ref="footer" class="list-footer" aria-live="polite">
        <template v-if="moreState === 'loading'">読み込み中…</template>
        <template v-else-if="moreState === 'error'">
          <p>読み込めませんでした</p>
          <button type="button" class="button" @click="retryMore">再読み込み</button>
        </template>
      </div>
    </template>
  </section>
</template>
