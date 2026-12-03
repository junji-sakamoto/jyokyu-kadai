import type { CookieOptions, Response } from 'express';
import type { IssuedTokens } from './auth.service.js';
import { ACCESS_TOKEN_TTL_SECONDS, REFRESH_TOKEN_TTL_MS } from './token.service.js';

export const ACCESS_TOKEN_COOKIE = 'access_token';
export const REFRESH_TOKEN_COOKIE = 'refresh_token';

/**
 * ログインの2つの Cookie（docs/機能定義書/01_新規登録とログイン.md 4.3）。
 * - HttpOnly：画面の JavaScript から読めない（悪いスクリプトに盗まれにくい）
 * - SameSite=Strict：ほかのサイトから始まった頼みには付かない（なりすましの防止。4.7）
 * - Path：access_token は /api の窓口すべて、refresh_token は出し直しとログアウト（/api/auth）にだけ送られる
 * - Secure：HTTPS で動かすとき（COOKIE_SECURE=true）だけ付ける
 */
function options(path: string, secure: boolean, maxAge?: number): CookieOptions {
  return { httpOnly: true, sameSite: 'strict', secure, path, ...(maxAge === undefined ? {} : { maxAge }) };
}

export function setAuthCookies(res: Response, tokens: IssuedTokens, secure: boolean): void {
  res.cookie(ACCESS_TOKEN_COOKIE, tokens.accessToken, options('/api', secure, ACCESS_TOKEN_TTL_SECONDS * 1000));
  res.cookie(REFRESH_TOKEN_COOKIE, tokens.refreshToken, options('/api/auth', secure, REFRESH_TOKEN_TTL_MS));
}

export function clearAuthCookies(res: Response, secure: boolean): void {
  res.clearCookie(ACCESS_TOKEN_COOKIE, options('/api', secure));
  res.clearCookie(REFRESH_TOKEN_COOKIE, options('/api/auth', secure));
}
