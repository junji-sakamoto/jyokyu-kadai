import { ReadingStatus } from '../generated/prisma/enums.js';

export { ReadingStatus };

/** ステータスの一覧（READING＝読書中、FINISHED＝読了。データ設計 2.3） */
export const READING_STATUSES = Object.values(ReadingStatus);
