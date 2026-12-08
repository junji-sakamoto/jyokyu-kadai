import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString } from 'class-validator';

/**
 * タイムラインの頼み方（docs/機能定義書/02_読書レビューとタイムライン.md 7章）。
 * タブは「全体」（all）と「フォロー中」（following。段階5で足した。#86）。知らないタブは 400
 */
export const TIMELINE_TABS = ['all', 'following'] as const;
export type TimelineTab = (typeof TIMELINE_TABS)[number];

export class ListReviewsQuery {
  @ApiPropertyOptional({ enum: TIMELINE_TABS, default: 'all' })
  @IsIn(TIMELINE_TABS, { message: '知らないタブです' })
  @IsOptional()
  tab?: TimelineTab;

  @ApiPropertyOptional({ description: '前の返事の nextCursor をそのまま送る。初めは送らない' })
  @IsString({ message: '続きの印が読めません' })
  @IsOptional()
  cursor?: string;
}
