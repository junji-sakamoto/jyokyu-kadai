/**
 * 吹き出しの文言（docs/画面設計.md 4章、7章。#122）。押すと何が起きるかと、そこで何ができるかを伝える
 */

/** ユーザー名（表示名と @ID）のリンク。自分のページにはフォローがないので、言い方を変える */
export function profileHint(displayName: string, isSelf: boolean): string {
  return isSelf ? '自分のページを開きます' : `${displayName}さんのページを開きます（フォローはここから）`
}

/** 書籍名のリンク（S-4 を開く） */
export const DETAIL_HINT = 'レビューの詳細を開きます（返信はここから）'
