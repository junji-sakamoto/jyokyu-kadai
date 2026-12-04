import { AppException } from '../common/errors/app.exception.js';

/** タイムラインの続きの印の中身：最後に出したレビューの投稿日時と ID（docs/データ設計.md 4.1） */
export interface ReviewCursor {
  createdAt: Date;
  id: bigint;
}

/**
 * 続きの印を作る（docs/機能定義書/02_読書レビューとタイムライン.md 4.4）。
 * 画面は中身を読まずにそのまま送り返すだけなので、JSON を Base64URL にした文字列にする
 */
export function encodeCursor(cursor: ReviewCursor): string {
  const json = JSON.stringify({ c: cursor.createdAt.toISOString(), i: cursor.id.toString() });
  return Buffer.from(json, 'utf8').toString('base64url');
}

/** 続きの印を読む。読めない印（書き換えた、壊れた）は 400 BAD_REQUEST */
export function decodeCursor(text: string): ReviewCursor {
  try {
    const value: unknown = JSON.parse(Buffer.from(text, 'base64url').toString('utf8'));
    if (typeof value === 'object' && value !== null && 'c' in value && 'i' in value) {
      const { c, i } = value;
      if (typeof c === 'string' && typeof i === 'string' && /^\d{1,20}$/.test(i)) {
        const createdAt = new Date(c);
        if (!Number.isNaN(createdAt.getTime())) return { createdAt, id: BigInt(i) };
      }
    }
  } catch {
    // JSON として読めないときは、下で 400 にする
  }
  throw new AppException('BAD_REQUEST', { cursor: ['続きの印が読めません'] });
}
