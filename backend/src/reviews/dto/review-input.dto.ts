import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { Equals, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Max, Min, type ValidationArguments } from 'class-validator';
import { countChars, MaxChars } from '../../common/validation/max-chars.decorator.js';
import { READING_STATUSES, type ReadingStatus } from '../reading-status.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/**
 * レビューを投稿・修正するときに受け取るもの（docs/機能定義書/02_読書レビューとタイムライン.md 4.1）。
 * multipart/form-data で届くので、どの項目も文字列で届く（星評価は数に直す）。
 * 写真のファイル（photo）は、ここではなく窓口の FileInterceptor で受け取る（docs/機能定義書/05_写真.md 7章）。
 * 文言は、画面と同じ（docs/画面設計.md 13章）。
 *
 * class-validator は、下に書いたルールから順に確かめ、最初の1つだけを返す（register.dto.ts と同じ）。
 */
export class ReviewInputDto {
  @ApiProperty({ example: '星の王子さま', description: '前後の空白を取り除いて1〜100文字' })
  @Transform(trim)
  @MaxChars(100, { message: '書籍名は100文字以内で入力してください' })
  @IsNotEmpty({ message: '書籍名を入力してください' })
  @IsString({ message: '書籍名を入力してください' })
  bookTitle!: string;

  @ApiPropertyOptional({ example: 'サン＝テグジュペリ', description: '前後の空白を取り除いて50文字まで。空なら保存しない' })
  // 空（または空白だけ）なら null にする（機能定義書 02 4.1）
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() || null : value))
  @MaxChars(50, { message: '著者は50文字以内で入力してください' })
  @IsString({ message: '著者は50文字以内で入力してください' })
  @IsOptional()
  author?: string | null;

  @ApiProperty({ enum: READING_STATUSES, example: 'READING' })
  @IsIn(READING_STATUSES, { message: 'ステータスを選んでください' })
  status!: ReadingStatus;

  @ApiProperty({ example: 4, minimum: 1, maximum: 5 })
  // multipart では "4" のような文字で届くので、数字だけの文字なら数に直す（それ以外はそのままにして、下で断る）
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value))
  @Max(5, { message: '星評価を選んでください' })
  @Min(1, { message: '星評価を選んでください' })
  @IsInt({ message: '星評価を選んでください' })
  rating!: number;

  @ApiProperty({ example: '大人になってから読むと、まったく違う本に見えた。', description: '前後の空白と改行を取り除いて1〜1000文字' })
  // trim は、前後の改行も取り除く。途中の改行はそのまま残す
  @Transform(trim)
  @MaxChars(1000, {
    message: ({ value }: ValidationArguments) => `感想は1000文字以内にしてください（今は${countChars(String(value))}文字）`,
  })
  @IsNotEmpty({ message: '感想を入力してください' })
  @IsString({ message: '感想を入力してください' })
  body!: string;

  @ApiPropertyOptional({ enum: ['true'], description: '修正で写真を外すときだけ true を送る（機能定義書 05 4.3）' })
  // 文字の 'true' だけを true に直す。それ以外（'false' など）はそのままにして、下で断る
  @Transform(({ value }: { value: unknown }) => (value === 'true' ? true : value))
  @Equals(true, { message: '写真を外すときは true を送ってください' })
  @IsOptional()
  removePhoto?: true;
}
