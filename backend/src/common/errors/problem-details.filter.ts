import { randomUUID } from 'node:crypto';
import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';
import { AppException } from './app.exception.js';
import { isDatabaseUnavailable } from './database-unavailable.js';
import { ERROR_CODES, type ErrorCode, type FieldErrors } from './error-code.js';

/** 返すエラーの形（ProblemDetail。RFC 9457） */
export interface ProblemDetail {
  type: 'about:blank';
  title: string;
  status: number;
  detail: string;
  instance: string;
  code: ErrorCode;
  errors?: FieldErrors;
  errorId?: string;
}

/** AppException 以外の HttpException（NestJS が投げるもの）を、どの code にするか */
const CODE_BY_STATUS: Partial<Record<number, ErrorCode>> = {
  [HttpStatus.BAD_REQUEST]: 'BAD_REQUEST',
  [HttpStatus.UNAUTHORIZED]: 'AUTH_REQUIRED',
  [HttpStatus.NOT_FOUND]: 'NOT_FOUND', // 知らない URL
  [HttpStatus.CONFLICT]: 'DUPLICATE',
  [HttpStatus.PAYLOAD_TOO_LARGE]: 'PAYLOAD_TOO_LARGE',
  [HttpStatus.SERVICE_UNAVAILABLE]: 'SERVICE_UNAVAILABLE', // /health でデータベースにつながらないとき
};

const TITLES: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  409: 'Conflict',
  413: 'Payload Too Large',
  500: 'Internal Server Error',
  503: 'Service Unavailable',
};

/**
 * すべてのエラーを、ProblemDetail と code の形にそろえて返す（docs/機能定義書/01_新規登録とログイン.md 7.1）。
 * 500 と 503 には errorId を付け、サーバーのログと照らし合わせられるようにする。
 */
@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemDetailsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    const body = this.toProblem(exception, request.originalUrl ?? request.url);
    response.status(body.status).type('application/problem+json').json(body);
  }

  toProblem(exception: unknown, instance: string): ProblemDetail {
    if (exception instanceof AppException) {
      return this.build(exception.code, instance, exception.errors, exception);
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const code = CODE_BY_STATUS[status];
      if (code) return this.build(code, instance, undefined, exception);
      // 決めていないステータス（405 など）は、ステータスをそのままにして、頼み方の誤りとして返す
      return { ...this.build('BAD_REQUEST', instance), status, title: TITLES[status] ?? 'Error' };
    }
    if (isDatabaseUnavailable(exception)) {
      return this.build('SERVICE_UNAVAILABLE', instance, undefined, exception);
    }
    return this.build('INTERNAL_ERROR', instance, undefined, exception);
  }

  private build(code: ErrorCode, instance: string, errors?: FieldErrors, cause?: unknown): ProblemDetail {
    const { status, detail } = ERROR_CODES[code];
    // ERROR_CODES のステータスは、すべて TITLES にある（予備の題名は要らない）
    const problem: ProblemDetail = { type: 'about:blank', title: TITLES[status], status, detail, instance, code };
    if (errors && Object.keys(errors).length > 0) problem.errors = errors;
    if (status >= 500) {
      problem.errorId = randomUUID();
      // 秘密の値を書かないように、エラーの名前と中身だけを書く（頼みの本文は書かない）
      this.logger.error(
        `errorId=${problem.errorId} ${instance} ${cause instanceof Error ? `${cause.name}: ${cause.message}` : String(cause)}`,
        cause instanceof Error ? cause.stack : undefined,
      );
    }
    return problem;
  }
}
