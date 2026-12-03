import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString } from 'class-validator';

/**
 * ログインで受け取るもの（docs/機能定義書/01_新規登録とログイン.md 4.3）。
 * 空でないかだけを確かめる（形やルールまで確かめると、登録のルールを教えることになるため。違えば「違います」とだけ返す）。
 */
export class LoginDto {
  @ApiProperty({ example: 'yamada@example.com' })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'メールアドレスとパスワードを入力してください' })
  @IsNotEmpty({ message: 'メールアドレスとパスワードを入力してください' })
  email!: string;

  @ApiProperty({ example: 'password123' })
  @IsString({ message: 'メールアドレスとパスワードを入力してください' })
  @IsNotEmpty({ message: 'メールアドレスとパスワードを入力してください' })
  password!: string;
}
