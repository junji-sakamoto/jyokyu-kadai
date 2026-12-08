<script setup lang="ts">
import { ref } from 'vue'
import { follow, unfollow, type FollowState } from '@/api/users'
import { useConfirmStore } from '@/stores/confirm'
import { useToastStore } from '@/stores/toast'

/**
 * 「フォロー」「フォロー中」のボタン（S-5、S-7。docs/機能定義書/06_プロフィール・本棚・フォロー.md UC-10）。
 *
 * - 「フォロー」：返事を待たずに「フォロー中」にし、フォロワー数を1つ増やす。返ってきた数に合わせる
 * - 「フォロー中」：S-8 で確かめてから解除し、返事が来たら「フォロー」に戻す
 * - 失敗したら押す前に戻し、お知らせで伝える
 *
 * 状態とフォロワー数は親が持つ（S-5 は数を出すため。S-7 は数を出さないので渡さなくてよい）。
 * ボタンは変えた状態を update で知らせるだけにする。
 * 返事が来るまでは押しても送らない。disabled にするとフォーカスが外れてキーボードの人が迷うので、aria-disabled にする
 */
const props = defineProps<{ username: string; displayName: string; following: boolean; followerCount?: number }>()
const emit = defineEmits<{ update: [state: FollowState] }>()

const confirm = useConfirmStore()
const toast = useToastStore()
const sending = ref(false)

async function toggle(): Promise<void> {
  if (sending.value) return
  const before: FollowState = { following: props.following, followerCount: props.followerCount ?? 0 }
  if (before.following) await stopFollowing(before)
  else await startFollowing(before)
}

async function startFollowing(before: FollowState): Promise<void> {
  sending.value = true
  emit('update', { following: true, followerCount: before.followerCount + 1 })
  try {
    emit('update', await follow(props.username))
    toast.show(`${props.displayName}さんをフォローしました`)
  } catch {
    emit('update', before)
    toast.show('フォローできませんでした。もう一度お試しください', true)
  } finally {
    sending.value = false
  }
}

async function stopFollowing(before: FollowState): Promise<void> {
  // 確かめているあいだに2回目を押されないよう、先に送っている印を立てる
  sending.value = true
  try {
    const ok = await confirm.ask({
      message: `${props.displayName}さんのフォローを解除しますか？`,
      okLabel: '解除する',
    })
    if (!ok) return
    emit('update', await unfollow(props.username))
  } catch {
    emit('update', before)
    toast.show('フォローを解除できませんでした。もう一度お試しください', true)
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <button
    type="button"
    class="button button-small"
    :class="following ? 'following' : 'button-primary'"
    :aria-disabled="sending"
    @click="toggle"
  >
    {{ following ? 'フォロー中' : 'フォロー' }}
  </button>
</template>
