import type { ListedUserForViewer } from './follows.service.js';

/**
 * フォロー中・フォロワーの一覧に出す1人の形（docs/機能定義書/06_プロフィール・本棚・フォロー.md 7章）。
 * ID は文字列にする（データ設計 2.1）
 */
export interface FollowUserResponse {
  id: string;
  username: string;
  displayName: string;
  bio: string | null;
  followedByMe: boolean;
  followsMe: boolean;
}

export interface FollowUserPageResponse {
  items: FollowUserResponse[];
  /** 続きの印。続きがなければ null */
  nextCursor: string | null;
}

export function toFollowUserResponse(user: ListedUserForViewer): FollowUserResponse {
  return {
    id: user.id.toString(),
    username: user.username,
    displayName: user.displayName,
    bio: user.bio,
    followedByMe: user.followedByMe,
    followsMe: user.followsMe,
  };
}
