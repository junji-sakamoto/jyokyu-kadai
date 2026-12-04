import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

/** 返信の一覧の頼み方（docs/機能定義書/04_返信.md 7章） */
export class ListRepliesQuery {
  @ApiPropertyOptional({ description: '前の返事の nextCursor をそのまま送る。初めは送らない' })
  @IsString({ message: '続きの印が読めません' })
  @IsOptional()
  cursor?: string;
}
