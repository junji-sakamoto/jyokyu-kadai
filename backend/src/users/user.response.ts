import type { User } from '../generated/prisma/client.js';

/**
 * 画面に返すユーザーの形（docs/機能定義書/01_新規登録とログイン.md 7章）。
 * - ID は文字列にする（BigInt は JSON で正しく扱えないため。データ設計 2.1）
 * - password_hash など、返してはいけない項目は入れない
 */
export interface UserResponse {
  id: string;
  username: string;
  displayName: string;
}

export function toUserResponse(user: Pick<User, 'id' | 'username' | 'displayName'>): UserResponse {
  return { id: user.id.toString(), username: user.username, displayName: user.displayName };
}

/**
 * ログインしている本人だけに返す形（新規登録、ログイン、me）。メールアドレスも入れる（S-6 に出すため。#88）。
 * ほかの人も読むレビュー・返信・プロフィールには、toUserResponse を使い、メールアドレスを入れない
 */
export interface MeResponse extends UserResponse {
  email: string;
}

export function toMeResponse(user: Pick<User, 'id' | 'username' | 'displayName' | 'email'>): MeResponse {
  return { ...toUserResponse(user), email: user.email };
}
