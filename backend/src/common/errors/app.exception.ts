import { HttpException } from '@nestjs/common';
import { ERROR_CODES, type ErrorCode, type FieldErrors } from './error-code.js';

/**
 * このアプリで投げるエラー。code から、返事のステータスと detail が決まる。
 * 例：throw new AppException('NOT_FOUND')
 * 例：throw new AppException('DUPLICATE', { email: ['このメールアドレスはすでに登録されています'] })
 */
export class AppException extends HttpException {
  constructor(
    readonly code: ErrorCode,
    readonly errors?: FieldErrors,
  ) {
    super(ERROR_CODES[code].detail, ERROR_CODES[code].status);
  }
}
