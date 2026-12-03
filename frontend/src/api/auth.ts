import { apiRequest } from './client'

/** サーバーが返すユーザーの形（docs/機能定義書/01_新規登録とログイン.md 7章。ID は文字列） */
export interface User {
  id: string
  username: string
  displayName: string
}

export interface RegisterInput {
  email: string
  password: string
  username: string
}

export interface LoginInput {
  email: string
  password: string
}

/** 新規登録（パスワード〈確認〉は画面だけで確かめるので、送らない） */
export function register(input: RegisterInput): Promise<User> {
  return apiRequest<User>('POST', '/auth/register', input)
}

export function login(input: LoginInput): Promise<User> {
  return apiRequest<User>('POST', '/auth/login', input)
}

export function logout(): Promise<void> {
  return apiRequest<void>('POST', '/auth/logout')
}

/** ログイン中のユーザー。ログインしていなければ 401（AUTH_REQUIRED） */
export function fetchMe(): Promise<User> {
  return apiRequest<User>('GET', '/auth/me')
}
