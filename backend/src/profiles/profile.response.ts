import type { User } from '../generated/prisma/client.js';

/** プロフィールに出す数と、見ている人とのつながり（機能定義書 06 4.1） */
export interface ProfileFacts {
  followingCount: number;
  followerCount: number;
  readingCount: number;
  finishedCount: number;
  followedByMe: boolean;
  followsMe: boolean;
}

/**
 * 画面に返すプロフィールの形（docs/機能定義書/06_プロフィール・本棚・フォロー.md 7章）。
 * ID は文字列、日時は世界標準時の ISO 8601 の文字列（データ設計 2.1）。メールアドレスは入れない（ほかの人も読むため）
 */
export interface ProfileResponse extends ProfileFacts {
  id: string;
  username: string;
  displayName: string;
  bio: string | null;
  createdAt: string;
}

export function toProfileResponse(
  user: Pick<User, 'id' | 'username' | 'displayName' | 'bio' | 'createdAt'>,
  facts: ProfileFacts,
): ProfileResponse {
  return {
    id: user.id.toString(),
    username: user.username,
    displayName: user.displayName,
    bio: user.bio,
    createdAt: user.createdAt.toISOString(),
    ...facts,
  };
}
