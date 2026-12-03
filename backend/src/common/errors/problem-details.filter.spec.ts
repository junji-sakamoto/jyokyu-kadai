/**
 * 例外フィルターの単体テスト（#28）。どのエラーが、どの code・ステータスの ProblemDetail になるかを確かめる。
 * 根拠：docs/機能定義書/01_新規登録とログイン.md 7.1
 */
import { BadRequestException, HttpException, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { AppException } from './app.exception.js';
import { ProblemDetailsFilter } from './problem-details.filter.js';

describe('ProblemDetailsFilter', () => {
  const filter = new ProblemDetailsFilter();
  let logError: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    // 500・503 のときに書くログを、テストの画面に出さない
    logError = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('AppException は、その code のステータスと detail になる', () => {
    expect(filter.toProblem(new AppException('SELF_ACTION'), '/api/x')).toEqual({
      type: 'about:blank',
      title: 'Bad Request',
      status: 400,
      detail: '自分には、この操作はできません',
      instance: '/api/x',
      code: 'SELF_ACTION',
    });
  });

  it('AppException の errors を付ける。空の errors は付けない', () => {
    expect(filter.toProblem(new AppException('VALIDATION_FAILED', { name: ['だめ'] }), '/x').errors).toEqual({ name: ['だめ'] });
    expect(filter.toProblem(new AppException('VALIDATION_FAILED', {}), '/x')).not.toHaveProperty('errors');
  });

  it.each([
    [new BadRequestException(), 400, 'BAD_REQUEST'],
    [new HttpException('x', 401), 401, 'AUTH_REQUIRED'],
    [new NotFoundException(), 404, 'NOT_FOUND'],
    [new HttpException('x', 409), 409, 'DUPLICATE'],
    [new HttpException('x', 413), 413, 'PAYLOAD_TOO_LARGE'],
    [new ServiceUnavailableException(), 503, 'SERVICE_UNAVAILABLE'],
  ])('NestJS の HttpException（%#）は、ステータスに合う code になる', (error, status, code) => {
    const problem = filter.toProblem(error, '/x');
    expect(problem).toMatchObject({ status, code });
  });

  it('決めていないステータス（405）は、ステータスをそのままにして BAD_REQUEST にする', () => {
    expect(filter.toProblem(new HttpException('x', 405), '/x')).toMatchObject({ status: 405, code: 'BAD_REQUEST', title: 'Error' });
  });

  it('データベースにつながらないエラーは 503（SERVICE_UNAVAILABLE）で errorId を付ける', () => {
    const error = new Prisma.PrismaClientInitializationError('つながらない', '7.10.1');
    const problem = filter.toProblem(error, '/x');
    expect(problem).toMatchObject({ status: 503, code: 'SERVICE_UNAVAILABLE' });
    expect(problem.errorId).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('思いがけないエラーは 500（INTERNAL_ERROR）で errorId を付け、ログにだけ中身を書く', () => {
    const problem = filter.toProblem(new Error('秘密'), '/x');
    expect(problem).toMatchObject({ status: 500, code: 'INTERNAL_ERROR' });
    expect(JSON.stringify(problem)).not.toContain('秘密');
    expect(logError).toHaveBeenCalledWith(expect.stringContaining('秘密'), expect.any(String));
  });

  it('Error でないもの（文字など）が投げられても 500 にする', () => {
    expect(filter.toProblem('文字だけ', '/x')).toMatchObject({ status: 500, code: 'INTERNAL_ERROR' });
    expect(logError).toHaveBeenCalledWith(expect.stringContaining('文字だけ'), undefined);
  });

  it('4xx には errorId を付けない', () => {
    expect(filter.toProblem(new AppException('NOT_FOUND'), '/x')).not.toHaveProperty('errorId');
  });

  it('catch は、ステータスと application/problem+json で返事をする', () => {
    const json = vi.fn();
    const type = vi.fn(() => ({ json }));
    const status = vi.fn(() => ({ type }));
    const host = {
      switchToHttp: () => ({
        getRequest: () => ({ originalUrl: '/api/a?b=1', url: '/a' }),
        getResponse: () => ({ status }),
      }),
    };
    filter.catch(new AppException('NOT_FOUND'), host as never);
    expect(status).toHaveBeenCalledWith(404);
    expect(type).toHaveBeenCalledWith('application/problem+json');
    expect(json).toHaveBeenCalledWith(expect.objectContaining({ code: 'NOT_FOUND', instance: '/api/a?b=1' }));
  });

  it('originalUrl がないときは url を instance にする', () => {
    const json = vi.fn();
    const host = {
      switchToHttp: () => ({
        getRequest: () => ({ url: '/only-url' }),
        getResponse: () => ({ status: () => ({ type: () => ({ json }) }) }),
      }),
    };
    filter.catch(new AppException('NOT_FOUND'), host as never);
    expect(json).toHaveBeenCalledWith(expect.objectContaining({ instance: '/only-url' }));
  });
});
