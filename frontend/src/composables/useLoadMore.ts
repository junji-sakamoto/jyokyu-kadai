import { onBeforeUnmount, onMounted, watch, type Ref } from 'vue'

/**
 * 一覧の下の端（target）が見えたら onVisible を呼ぶ（docs/画面設計.md 4章「続きの読み込み」）。
 * S-3 のタイムラインと S-4 の返信の一覧で使う（#65）。
 *
 * - 画面の下から 200px 手前で呼ぶ
 * - 下の端は読み込みが終わってから出てくるので、出てきたら見張る
 * - 読み終えても下の端がまだ見えているとき（画面が縦に長いとき）は、recheck で見張り直して続けて読む
 * - 読んでいる最中か、読めなかったあとかは、呼ぶ側が onVisible の中で確かめる（読めなかったあとは自動では読み直さない）
 */
export function useLoadMore(target: Readonly<Ref<HTMLElement | null>>, onVisible: () => void) {
  let observer: IntersectionObserver | undefined

  function recheck(): void {
    if (!observer || !target.value) return
    observer.unobserve(target.value)
    observer.observe(target.value)
  }

  onMounted(() => {
    if (typeof IntersectionObserver === 'undefined') return
    observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) onVisible()
      },
      { rootMargin: '0px 0px 200px 0px' },
    )
    if (target.value) observer.observe(target.value)
  })

  watch(target, (el, old) => {
    if (old) observer?.unobserve(old)
    if (el) observer?.observe(el)
  })

  onBeforeUnmount(() => observer?.disconnect())

  return { recheck }
}
