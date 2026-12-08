import { apiRequest } from './client'
import type { ReviewPage } from './reviews'

/**
 * サーバーが返すプロフィールの形（docs/機能定義書/06_プロフィール・本棚・フォロー.md 7章）。
 * 数は開いたときに数えたもの。自分のプロフィールでは followedByMe と followsMe は false
 */
export interface Profile {
  id: string
  username: string
  displayName: string
  bio: string | null
  createdAt: string
  followingCount: number
  followerCount: number
  readingCount: number
  finishedCount: number
  followedByMe: boolean
  followsMe: boolean
}

/** 本棚のタブ（reading＝読書中、finished＝読了） */
export type Shelf = 'reading' | 'finished'

/** プロフィールを編集するときに送るもの（4.3）。前後の空白はサーバーでも取り除く */
export interface ProfileInput {
  displayName: string
  bio: string
}

const userPath = (username: string) => `/users/${encodeURIComponent(username)}`

/** F-61 プロフィール。いないユーザーは 404（NOT_FOUND） */
export function fetchProfile(username: string): Promise<Profile> {
  return apiRequest<Profile>('GET', userPath(username))
}

/**
 * F-62 本棚。初めは続きの印を送らない。
 * 続きの印は、サーバーから受け取ったものをそのまま送り返す（中身は読まない）
 */
export function fetchShelf(username: string, shelf: Shelf, cursor?: string | null): Promise<ReviewPage> {
  const query = new URLSearchParams({ shelf })
  if (cursor) query.set('cursor', cursor)
  return apiRequest<ReviewPage>('GET', `${userPath(username)}/reviews?${query.toString()}`)
}

/** F-63 自分のプロフィールを編集する。直したプロフィールが返る */
export function updateProfile(input: ProfileInput): Promise<Profile> {
  return apiRequest<Profile>('PATCH', '/me/profile', input)
}

/** フォローした・解除したあとの状態（7章）。フォロワー数はサーバーで数え直したもの */
export interface FollowState {
  following: boolean
  followerCount: number
}

/** F-64 フォローする。すでにフォローしていても今の状態が返る。自分は 400（SELF_ACTION）、いない人は 404 */
export function follow(username: string): Promise<FollowState> {
  return apiRequest<FollowState>('PUT', `${userPath(username)}/follow`)
}

/** F-65 フォローを解除する。フォローしていなくても今の状態が返る */
export function unfollow(username: string): Promise<FollowState> {
  return apiRequest<FollowState>('DELETE', `${userPath(username)}/follow`)
}

/** S-7 の一覧に出す1人の形（7章「ユーザーの一覧の形」） */
export interface FollowUser {
  id: string
  username: string
  displayName: string
  bio: string | null
  followedByMe: boolean
  followsMe: boolean
}

export interface FollowUserPage {
  items: FollowUser[]
  nextCursor: string | null
}

/** S-7 のタブ（following＝その人がフォローしている人、followers＝その人をフォローしている人） */
export type FollowList = 'following' | 'followers'

/** F-66 フォロー中・フォロワーの一覧。フォローした日時の新しい順に20人 */
export function fetchFollowList(username: string, kind: FollowList, cursor?: string | null): Promise<FollowUserPage> {
  const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''
  return apiRequest<FollowUserPage>('GET', `${userPath(username)}/${kind}${query}`)
}
