import { ValidationPipe, type ValidationError } from '@nestjs/common';
import { AppException } from '../errors/app.exception.js';
import type { FieldErrors } from '../errors/error-code.js';

/**
 * 受け取ったデータを、データの形のクラス（DTO）のルールで確かめる（中級の Bean Validation にあたる）。
 * - 知らない項目は断る（画面を通さずに余計な項目を送られても、使わない）
 * - エラーは VALIDATION_FAILED と、項目ごとの文言（errors）で返す（docs/機能定義書/01_新規登録とログイン.md 7.1）
 * - 文言は、DTO のそれぞれのルールに日本語で書く（docs/画面設計.md 13章と同じ文言）
 */
export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    // 1つの項目に問題がいくつあっても、最初の1つだけを出す（画面と同じ）
    stopAtFirstError: true,
    exceptionFactory: (errors) => new AppException('VALIDATION_FAILED', toFieldErrors(errors)),
  });
}

export function toFieldErrors(errors: ValidationError[], parent = ''): FieldErrors {
  const result: FieldErrors = {};
  for (const error of errors) {
    const name = parent ? `${parent}.${error.property}` : error.property;
    const messages = Object.entries(error.constraints ?? {}).map(([rule, message]) =>
      rule === 'whitelistValidation' ? '知らない項目です' : message,
    );
    if (messages.length > 0) result[name] = messages;
    if (error.children?.length) Object.assign(result, toFieldErrors(error.children, name));
  }
  return result;
}
