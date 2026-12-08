import { AppException } from '../common/errors/app.exception.js';

/**
 * タイムラインの続きの印の中身：最後に出したレビューの投稿日時と ID（docs/データ設計.md 4.1）。
 * 「日時と ID の組」で並べるほかの一覧にも、同じ形を使う：返信、本棚の読了のタブ（createdAt に読了の日時を入れる）、
 * フォロー中・フォロワーの一覧（createdAt にフォローした日時、id に相手のユーザーの ID を入れる。機能定義書 06 4.2、4.5）
 */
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

/** 続きの印で読む一覧の1回分。続きがなければ nextCursor は null */
export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

/**
 * 1件多く（size + 1 件）読んだ行を、size 件と続きの印にする。
 * size + 1 件目があるときだけ、size 件目を続きの印にする（なければ null）
 */
export function toPage<T>(rows: T[], size: number, cursorOf: (last: T) => ReviewCursor): Page<T> {
  const items = rows.slice(0, size);
  const last = rows.length > size ? items.at(-1) : undefined;
  return { items, nextCursor: last === undefined ? null : encodeCursor(cursorOf(last)) };
}
