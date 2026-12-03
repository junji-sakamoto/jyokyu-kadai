import type { CookieOptions, Response } from 'express';
import type { IssuedTokens } from './auth.service.js';
import { REFRESH_TOKEN_TTL_MS } from './token.service.js';

export const ACCESS_TOKEN_COOKIE = 'access_token';
export const REFRESH_TOKEN_COOKIE = 'refresh_token';

/**
 * ログインの2つの Cookie（docs/機能定義書/01_新規登録とログイン.md 4.3）。
 * - HttpOnly：画面の JavaScript から読めない（悪いスクリプトに盗まれにくい）
 * - SameSite=Strict：ほかのサイトから始まった頼みには付かない（なりすましの防止。4.7）
 * - Path：access_token は /api の窓口すべて、refresh_token は出し直しとログアウト（/api/auth）にだけ送られる
 * - Secure：HTTPS で動かすとき（COOKIE_SECURE=true）だけ付ける
 * - 期限（Max-Age）：2つとも、リフレッシュトークンと同じ7日
 *
 * アクセストークンの Cookie の期限を、トークンの中身（JWT）の15分に合わせてはいけない（#34）。
 * 15分でブラウザが Cookie ごと消すと、サーバーは「期限切れ（TOKEN_INVALID）」ではなく「ログインしていない（AUTH_REQUIRED）」と返し、
 * 画面がトークンを出し直さないため、リフレッシュトークンが有効なのにログアウトされてしまう。
 * Cookie が残っていても、15分を過ぎた JWT はサーバーが受け付けない（TOKEN_INVALID）ので、守りは弱まらない。
 */
function options(path: string, secure: boolean, maxAge?: number): CookieOptions {
  return { httpOnly: true, sameSite: 'strict', secure, path, ...(maxAge === undefined ? {} : { maxAge }) };
}

export function setAuthCookies(res: Response, tokens: IssuedTokens, secure: boolean): void {
  res.cookie(ACCESS_TOKEN_COOKIE, tokens.accessToken, options('/api', secure, REFRESH_TOKEN_TTL_MS));
  res.cookie(REFRESH_TOKEN_COOKIE, tokens.refreshToken, options('/api/auth', secure, REFRESH_TOKEN_TTL_MS));
}

export function clearAuthCookies(res: Response, secure: boolean): void {
  res.clearCookie(ACCESS_TOKEN_COOKIE, options('/api', secure));
  res.clearCookie(REFRESH_TOKEN_COOKIE, options('/api/auth', secure));
}
