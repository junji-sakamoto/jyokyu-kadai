import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

/** フォロー中・フォロワーの一覧の頼み方（docs/機能定義書/06_プロフィール・本棚・フォロー.md 7章） */
export class ListFollowsQuery {
  @ApiPropertyOptional({ description: '前の返事の nextCursor をそのまま送る。初めは送らない' })
  @IsString({ message: '続きの印が読めません' })
  @IsOptional()
  cursor?: string;
}
