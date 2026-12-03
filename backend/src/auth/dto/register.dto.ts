import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsString, Length, Matches, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/**
 * 新規登録で受け取るもの（docs/機能定義書/01_新規登録とログイン.md 4.1）。
 * 文言は、画面と同じ（docs/画面設計.md 13章）。パスワード（確認）は画面だけで確かめるので、受け取らない。
 *
 * 1つの項目に問題がいくつあっても、最初の1つだけを返す。class-validator は、**下に書いたルールから順に**確かめる
 * （デコレーターは下から順に付くため。#30 のテストで確かめた）。そのため、先に確かめたいルール（空でないか）を一番下に書く。
 */
export class RegisterDto {
  @ApiProperty({ example: 'yamada@example.com' })
  @Transform(trim)
  @IsEmail({}, { message: 'メールアドレスの形式が正しくありません' })
  @MaxLength(255, { message: 'メールアドレスの形式が正しくありません' })
  @IsNotEmpty({ message: 'メールアドレスを入力してください' })
  @IsString({ message: 'メールアドレスを入力してください' })
  email!: string;

  @ApiProperty({ example: 'password123', description: '8〜72文字。半角の英数字と記号だけ' })
  @Matches(/^[\x21-\x7e]+$/, { message: 'パスワードには半角の英数字と記号だけが使えます' })
  @Length(8, 72, { message: 'パスワードは8文字以上、72文字以内で入力してください' })
  @IsString({ message: 'パスワードは8文字以上、72文字以内で入力してください' })
  password!: string;

  @ApiProperty({ example: 'yamada_taro', description: '@ID。1〜20文字。半角の英字、数字、_ だけ。先頭の @ は取る' })
  // 先頭の @ を取り、前後の空白を取ってから確かめる
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().replace(/^@/, '') : value))
  @Matches(/^[A-Za-z0-9_]+$/, { message: 'ユーザー名には半角英数字と _ だけが使えます' })
  @MaxLength(20, { message: 'ユーザー名は20文字以内で入力してください' })
  @IsNotEmpty({ message: 'ユーザー名を入力してください' })
  @IsString({ message: 'ユーザー名を入力してください' })
  username!: string;
}
