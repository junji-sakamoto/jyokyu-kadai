/**
 * 送り元（Origin）の確認の単体テスト（#28）。根拠：docs/機能定義書/01_新規登録とログイン.md 4.7
 */
import type { ConfigService } from '@nestjs/config';
import { AppException } from '../errors/app.exception.js';
import { OriginGuard } from './origin.guard.js';

const context = (method: string, origin?: string) =>
  ({ switchToHttp: () => ({ getRequest: () => ({ method, headers: origin ? { origin } : {} }) }) }) as never;

const guardWith = (allowed?: string) =>
  new OriginGuard({ get: (_key: string, fallback: string) => allowed ?? fallback } as unknown as ConfigService);

describe('OriginGuard', () => {
  it.each(['GET', 'HEAD', 'OPTIONS'])('%s は、送り元を確かめずに通す', (method) => {
    expect(guardWith().canActivate(context(method))).toBe(true);
  });

  it.each(['POST', 'PUT', 'PATCH', 'DELETE'])('%s は、許した送り元なら通す', (method) => {
    expect(guardWith().canActivate(context(method, 'http://localhost:5173'))).toBe(true);
  });

  it('許していない送り元は ORIGIN_NOT_ALLOWED', () => {
    expect(() => guardWith().canActivate(context('POST', 'https://evil.example'))).toThrow(AppException);
  });

  it('送り元がないときも断る', () => {
    expect(() => guardWith().canActivate(context('DELETE'))).toThrow(AppException);
  });

  it('ALLOWED_ORIGINS は、カンマで区切った複数を許し、前後の空白と空の項目を無視する', () => {
    const guard = guardWith(' https://a.example , ,https://b.example ');
    expect(guard.canActivate(context('POST', 'https://a.example'))).toBe(true);
    expect(guard.canActivate(context('POST', 'https://b.example'))).toBe(true);
    expect(() => guard.canActivate(context('POST', 'http://localhost:5173'))).toThrow(AppException);
  });
});
