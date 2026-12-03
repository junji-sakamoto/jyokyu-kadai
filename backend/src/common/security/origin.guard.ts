import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { AppException } from '../errors/app.exception.js';

/** データを変えない頼み。送り元を確かめない */
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * なりすまし（CSRF）を防ぐため、データを変える頼み（POST、PUT、PATCH、DELETE）の送り元（Origin ヘッダー）を確かめる。
 * 許した送り元（環境変数 ALLOWED_ORIGINS。カンマで区切る）でなければ、403（ORIGIN_NOT_ALLOWED）で断る。
 * Origin がない頼みも断る。Cookie の SameSite=Strict と重ねて守る（docs/機能定義書/01_新規登録とログイン.md 4.7）。
 */
@Injectable()
export class OriginGuard implements CanActivate {
  private readonly allowed: Set<string>;

  constructor(config: ConfigService) {
    const raw = config.get<string>('ALLOWED_ORIGINS', 'http://localhost:5173');
    this.allowed = new Set(
      raw
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    );
  }

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (SAFE_METHODS.has(request.method)) return true;
    const origin = request.headers.origin;
    if (origin && this.allowed.has(origin)) return true;
    throw new AppException('ORIGIN_NOT_ALLOWED');
  }
}
