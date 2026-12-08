/**
 * サーバーのログの単体テスト（#98）。根拠：docs/非機能要件.md 4章（AWS では CloudWatch Logs、秘密を書かない）
 */
import { EventEmitter } from 'node:events';
import { Logger } from '@nestjs/common';
import type { Request, Response } from 'express';
import { createAppLogger } from './app-logger.js';
import { requestLogger } from './request-logger.js';

describe('createAppLogger', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('LG-01 本番（NODE_ENV=production）では、1行に1つの JSON で書く', () => {
    const write = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    createAppLogger('production').log('起動しました', 'Main');
    const line = String(write.mock.calls[0][0]);
    expect(line.trim().split('\n')).toHaveLength(1);
    expect(JSON.parse(line)).toMatchObject({ level: 'log', message: '起動しました', context: 'Main' });
  });

  it('LG-02 手元（NODE_ENV なし）では、JSON ではない読みやすい形で書く', () => {
    const write = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    createAppLogger(undefined).log('起動しました', 'Main');
    const line = String(write.mock.calls[0][0]);
    expect(line).toContain('起動しました');
    expect(() => JSON.parse(line)).toThrow();
  });
});

describe('requestLogger', () => {
  const run = (method: string, originalUrl: string, headers: Record<string, string> = {}) => {
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const res = Object.assign(new EventEmitter(), { statusCode: 201 });
    const next = vi.fn();
    const times = [1000, 1012.4];
    requestLogger(() => times.shift() ?? 0)({ method, originalUrl, headers } as unknown as Request, res as unknown as Response, next);
    expect(next).toHaveBeenCalledOnce();
    res.emit('finish');
    return log;
  };

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('LG-03 返し終えたら、方法・道・状態・かかった時間を1行で書く', () => {
    const log = run('POST', '/api/reviews');
    expect(log).toHaveBeenCalledExactlyOnceWith('POST /api/reviews 201 12ms');
  });

  it('LG-04 クエリと Cookie は書かない', () => {
    const log = run('GET', '/api/reviews?cursor=abc&tab=all', { cookie: 'access_token=秘密' });
    const line = String(log.mock.calls[0][0]);
    expect(line).toBe('GET /api/reviews 201 12ms');
    expect(line).not.toContain('秘密');
  });

  it('LG-05 /health（ALB が30秒ごとに確かめる）は書かない', () => {
    const log = run('GET', '/health');
    expect(log).not.toHaveBeenCalled();
  });
});
