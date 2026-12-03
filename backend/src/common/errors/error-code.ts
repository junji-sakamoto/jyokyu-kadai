import { HttpStatus } from '@nestjs/common';

/**
 * エラーの原因を見分ける code の一覧（docs/機能定義書/01_新規登録とログイン.md 7.1）。
 * 画面は、この code を見て、出す文言や動き（ログイン画面へ移すなど）を決める。
 */
export const ERROR_CODES = {
  VALIDATION_FAILED: { status: HttpStatus.BAD_REQUEST, detail: '入力に問題があります' },
  BAD_REQUEST: { status: HttpStatus.BAD_REQUEST, detail: '頼み方に誤りがあります' },
  SELF_ACTION: { status: HttpStatus.BAD_REQUEST, detail: '自分には、この操作はできません' },
  LOGIN_FAILED: { status: HttpStatus.UNAUTHORIZED, detail: 'メールアドレスまたはパスワードが違います' },
  AUTH_REQUIRED: { status: HttpStatus.UNAUTHORIZED, detail: 'ログインしてください' },
  TOKEN_INVALID: {
    status: HttpStatus.UNAUTHORIZED,
    detail: 'ログインの期限が切れました。もう一度ログインしてください',
  },
  ORIGIN_NOT_ALLOWED: { status: HttpStatus.FORBIDDEN, detail: 'この操作はできません' },
  NOT_FOUND: { status: HttpStatus.NOT_FOUND, detail: '見つかりません' },
  DUPLICATE: { status: HttpStatus.CONFLICT, detail: 'メールアドレスかユーザー名が、もう使われています' },
  PAYLOAD_TOO_LARGE: { status: HttpStatus.PAYLOAD_TOO_LARGE, detail: '写真は5MBまでです' },
  INTERNAL_ERROR: {
    status: HttpStatus.INTERNAL_SERVER_ERROR,
    detail: '処理できませんでした。もう一度お試しください',
  },
  SERVICE_UNAVAILABLE: {
    status: HttpStatus.SERVICE_UNAVAILABLE,
    detail: 'ただいま処理できません。時間をおいて、もう一度お試しください',
  },
} as const;

export type ErrorCode = keyof typeof ERROR_CODES;

/** 項目ごとのエラーの文言（項目名 → 文言の一覧） */
export type FieldErrors = Record<string, string[]>;
