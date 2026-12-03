/**
 * 入力のチェックのエラーの組み立ての単体テスト（#28）。根拠：docs/機能定義書/01_新規登録とログイン.md 7.1
 */
import type { ValidationError } from '@nestjs/common';
import { AppException } from '../errors/app.exception.js';
import { createValidationPipe, toFieldErrors } from './validation.pipe.js';

const error = (property: string, constraints?: Record<string, string>, children: ValidationError[] = []): ValidationError => ({
  property,
  constraints,
  children,
});

describe('toFieldErrors', () => {
  it('項目ごとに、ルールの文言を並べる', () => {
    expect(toFieldErrors([error('email', { isEmail: 'メールアドレスの形式が正しくありません' })])).toEqual({
      email: ['メールアドレスの形式が正しくありません'],
    });
  });

  it('知らない項目（whitelistValidation）は「知らない項目です」にする', () => {
    expect(toFieldErrors([error('isAdmin', { whitelistValidation: 'property isAdmin should not exist' })])).toEqual({
      isAdmin: ['知らない項目です'],
    });
  });

  it('入れ子の項目は「親.子」の名前にする。文言のない親は出さない', () => {
    expect(toFieldErrors([error('user', undefined, [error('name', { isString: '名前を入力してください' })])])).toEqual({
      'user.name': ['名前を入力してください'],
    });
  });

  it('ルールが空の項目は出さない', () => {
    expect(toFieldErrors([error('a', {})])).toEqual({});
  });
});

describe('createValidationPipe', () => {
  it('エラーを VALIDATION_FAILED の AppException にする', () => {
    const pipe = createValidationPipe() as unknown as { exceptionFactory: (errors: ValidationError[]) => unknown };
    const result = pipe.exceptionFactory([error('name', { isString: 'だめ' })]);
    expect(result).toBeInstanceOf(AppException);
    expect(result).toMatchObject({ code: 'VALIDATION_FAILED', errors: { name: ['だめ'] } });
  });
});
