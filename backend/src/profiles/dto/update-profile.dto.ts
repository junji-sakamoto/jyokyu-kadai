import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { MaxChars } from '../../common/validation/max-chars.decorator.js';

/**
 * プロフィールを編集するときに受け取るもの（docs/機能定義書/06_プロフィール・本棚・フォロー.md 4.3）。
 * 文言は、画面と同じ（docs/画面設計.md 13章）。class-validator は、下に書いたルールから順に確かめる（review-input.dto.ts と同じ）
 */
export class UpdateProfileDto {
  @ApiProperty({ example: '山田太郎', description: '前後の空白を取り除いて1〜50文字' })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @MaxChars(50, { message: '表示名は50文字以内で入力してください' })
  @IsNotEmpty({ message: '表示名を入力してください' })
  @IsString({ message: '表示名を入力してください' })
  displayName!: string;

  @ApiPropertyOptional({
    example: '技術書を中心に読んでいます。',
    description: '前後の空白と改行を取り除いて160文字まで。途中の改行は残す。空（または送らない）なら、自己紹介をなくす',
  })
  // 空（または空白だけ）なら null にする（4.3）。著者（review-input.dto.ts）と同じ
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() || null : value))
  @MaxChars(160, { message: '自己紹介は160文字以内で入力してください' })
  @IsString({ message: '自己紹介は160文字以内で入力してください' })
  @IsOptional()
  bio?: string | null;
}
