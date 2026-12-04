import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString } from 'class-validator';

/**
 * タイムラインの頼み方（docs/機能定義書/02_読書レビューとタイムライン.md 7章）。
 * 「フォロー中」（following）は段階5で足す。それまでは知らないタブとして 400 にする（#40）
 */
export const TIMELINE_TABS = ['all'] as const;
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
