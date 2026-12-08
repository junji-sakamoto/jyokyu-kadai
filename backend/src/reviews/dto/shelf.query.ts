import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString } from 'class-validator';
import type { ReadingStatus } from '../reading-status.js';

/** 本棚のタブ（docs/機能定義書/06_プロフィール・本棚・フォロー.md 4.2、7章） */
export const SHELVES = ['reading', 'finished'] as const;
export type Shelf = (typeof SHELVES)[number];

/** タブごとに出すレビューのステータス */
export const SHELF_STATUS: Record<Shelf, ReadingStatus> = { reading: 'READING', finished: 'FINISHED' };

/** 本棚の頼み方。タブを送らなければ「読書中」 */
export class ShelfQuery {
  @ApiPropertyOptional({ enum: SHELVES, default: 'reading' })
  @IsIn(SHELVES, { message: '知らないタブです' })
  @IsOptional()
  shelf?: Shelf;

  @ApiPropertyOptional({ description: '前の返事の nextCursor をそのまま送る。初めは送らない' })
  @IsString({ message: '続きの印が読めません' })
  @IsOptional()
  cursor?: string;
}
