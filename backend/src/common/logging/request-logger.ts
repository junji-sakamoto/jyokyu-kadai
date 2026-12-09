import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

const logger = new Logger('HTTP');

/**
 * 頼みごとに、返し終えたときに1行のログを出す（#98。docs/非機能要件.md 4章）。例：`GET /api/reviews 200 12ms`
 * - 秘密を書かないため、方法・道・状態・かかった時間だけを書く。Cookie などのヘッダーと本文は書かない。
 *   道のクエリ（?cursor= など）も書かない
 * - /health は ALB が30秒ごとに確かめるので、書かない（ログが埋まらないように）
 */
export function requestLogger(now: () => number = () => performance.now()) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const path = req.originalUrl.split('?')[0];
    if (path !== '/health') {
      const started = now();
      res.on('finish', () => {
        logger.log(`${req.method} ${path} ${res.statusCode} ${Math.round(now() - started)}ms`);
      });
    }
    next();
  };
}
