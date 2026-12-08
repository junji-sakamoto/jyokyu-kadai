import { ConsoleLogger } from '@nestjs/common';

/**
 * サーバーのログの書き手（#98。docs/非機能要件.md 4章）。
 * - 本番（NODE_ENV=production。AWS の ECS）：1行に1つの JSON。CloudWatch Logs で、項目（level、context など）ごとに探せる
 * - 手元：今までどおり、色の付いた読みやすい形
 */
export function createAppLogger(nodeEnv: string | undefined): ConsoleLogger {
  return new ConsoleLogger({ json: nodeEnv === 'production' });
}
