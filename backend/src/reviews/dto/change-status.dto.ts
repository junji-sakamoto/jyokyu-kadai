import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import { READING_STATUSES, type ReadingStatus } from '../reading-status.js';

/** ステータスを変えるときに受け取るもの（docs/機能定義書/02_読書レビューとタイムライン.md 4.7） */
export class ChangeStatusDto {
  @ApiProperty({ enum: READING_STATUSES, example: 'FINISHED' })
  @IsIn(READING_STATUSES, { message: 'ステータスを選んでください' })
  status!: ReadingStatus;
}
