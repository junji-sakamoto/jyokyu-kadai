import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, type ValidationArguments } from 'class-validator';
import { countChars, MaxChars } from '../../common/validation/max-chars.decorator.js';

/**
 * 返信するときに受け取るもの（docs/機能定義書/04_返信.md 4.1）。JSON で届く。
 * 文言は、画面と同じ（docs/画面設計.md 13章）。下に書いたルールから順に確かめる（review-input.dto.ts と同じ）
 */
export class ReplyInputDto {
  @ApiProperty({ example: '私も読み返してみます', description: '前後の空白と改行を取り除いて1〜280文字' })
  // trim は、前後の改行も取り除く。途中の改行はそのまま残す
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @MaxChars(280, {
    message: ({ value }: ValidationArguments) => `280文字以内にしてください（今は${countChars(String(value))}文字）`,
  })
  @IsNotEmpty({ message: '返信を入力してください' })
  @IsString({ message: '返信を入力してください' })
  body!: string;
}
