import { nextTick, ref, type Ref } from 'vue'
import { useLoadMore } from './useLoadMore'

/** 続きの印で読む一覧の1回分（20件と、続きの印。続きがなければ null） */
export interface Page<T> {
  items: T[]
  nextCursor: string | null
}

/**
 * 続きの印で読む一覧（docs/画面設計.md 4章「続きの読み込み」）。
 * S-3 タイムライン・S-5 本棚のレビューと、S-7 のユーザーの一覧で使う
 * （もとは HomeView.vue にあった。#88 でレビューの一覧に、#90 で項目の型を選べる形にした）。
 *
 * - loadFirst で初めの20件を読み、一覧の下の端（footer）が見えたら続きを読む
 * - 続きを読めなかったあとは、自動では読み直さない（retryMore＝「再読み込み」を押してもらう）
 * - 読み直したら（タブや人を変えたとき）、前の遅れた返事では一覧を書きかえない
 */
export function usePagedList<T extends { id: string }>(options: {
  /** 1回分を読む。cursor が null なら初めから */
  fetchPage: (cursor: string | null) => Promise<Page<T>>
  /** 一覧の下の端 */
  footer: Readonly<Ref<HTMLElement | null>>
  /** 一覧を囲む部品（消したあとのフォーカスの移し先をさがす） */
  section?: Readonly<Ref<HTMLElement | null>>
  /** 一覧が空になったときのフォーカスの移し先（ページの見出し） */
  heading?: Readonly<Ref<HTMLElement | null>>
  /** 消したあとにフォーカスを移す、1件ごとの部品（例：レビューの書籍名） */
  focusSelector?: string
}) {
  /** 初めの読み込みの状態 */
  const state = ref<'loading' | 'ready' | 'error'>('loading')
  /** 続きの読み込みの状態 */
  const moreState = ref<'idle' | 'loading' | 'error'>('idle')
  const items = ref<T[]>([]) as Ref<T[]>
  const nextCursor = ref<string | null>(null)

  /** 何回目の初めの読み込みか。読み直したあとに、前の読み込みの遅れた返事を捨てるため */
  let seq = 0

  async function loadFirst(): Promise<void> {
    const mine = ++seq
    state.value = 'loading'
    moreState.value = 'idle'
    try {
      const page = await options.fetchPage(null)
      if (mine !== seq) return
      items.value = page.items
      nextCursor.value = page.nextCursor
      state.value = 'ready'
    } catch {
      if (mine !== seq) return
      state.value = 'error'
    }
  }

  async function loadMore(): Promise<void> {
    if (!nextCursor.value || moreState.value === 'loading') return
    const mine = seq
    moreState.value = 'loading'
    try {
      const page = await options.fetchPage(nextCursor.value)
      if (mine !== seq) return
      items.value.push(...page.items)
      nextCursor.value = page.nextCursor
      moreState.value = 'idle'
    } catch {
      if (mine !== seq) return
      moreState.value = 'error'
      return
    }
    recheck()
  }

  const { recheck } = useLoadMore(options.footer, () => {
    if (state.value === 'ready' && moreState.value === 'idle') void loadMore()
  })

  function retryMore(): void {
    moreState.value = 'idle'
    void loadMore()
  }

  /** 一番上に足す（投稿したとき） */
  function prepend(item: T): void {
    items.value.unshift(item)
  }

  /** その1件を書きかえる（並び順は変えない） */
  function replace(item: T): void {
    const index = items.value.findIndex((i) => i.id === item.id)
    if (index >= 0) items.value[index] = item
  }

  /**
   * 一覧から外す。押した「削除」ボタンがなくなるので、フォーカスがページの先頭へ戻ってしまう。
   * キーボードで使う人が迷わないよう、同じ位置に来た項目（なければ1つ前）へ、
   * 1件もなくなったら見出しへ移す。送っているあいだにほかの部品へ移っていたら、動かさない（#51）
   */
  function remove(item: T): void {
    const index = items.value.findIndex((i) => i.id === item.id)
    if (index < 0) return
    items.value = items.value.filter((i) => i.id !== item.id)
    void focusAfterRemoval(index)
  }

  async function focusAfterRemoval(index: number): Promise<void> {
    await nextTick()
    if (document.activeElement && document.activeElement !== document.body) return
    const targets = options.focusSelector
      ? (options.section?.value?.querySelectorAll<HTMLElement>(options.focusSelector) ?? [])
      : []
    const target = targets[Math.min(index, targets.length - 1)] ?? options.heading?.value
    target?.focus()
  }

  return { state, moreState, items, nextCursor, loadFirst, retryMore, prepend, replace, remove }
}

/** レビューの一覧で、消したあとにフォーカスを移す先（書籍名） */
export const REVIEW_FOCUS = 'article.review .book-title'
