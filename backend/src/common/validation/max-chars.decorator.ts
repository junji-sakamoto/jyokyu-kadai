import { ValidateBy, type ValidationArguments, type ValidationOptions } from 'class-validator';

/**
 * 文字数を数える（docs/機能一覧.md 3.2）。全角と半角を区別せず、絵文字も1文字と数える。
 * 画面（frontend/src/utils/text.ts）と同じく Array.from で数える。
 * class-validator の MaxLength は、異体字セレクタ（️ など）を数えないので、画面と数がずれる。そのため自前で数える（#40）
 */
export function countChars(value: string): number {
  return Array.from(value).length;
}

/**
 * 文字列が max 文字以内か（Array.from で数える）。
 * 文言を関数にすると、今の文字数を文言に入れられる（例：「感想は1000文字以内にしてください（今は1001文字）」）
 */
export function MaxChars(
  max: number,
  options: Omit<ValidationOptions, 'message'> & { message: string | ((args: ValidationArguments) => string) },
): PropertyDecorator {
  return ValidateBy(
    {
      name: 'maxChars',
      constraints: [max],
      validator: {
        validate: (value: unknown) => typeof value === 'string' && countChars(value) <= max,
      },
    },
    options,
  );
}
