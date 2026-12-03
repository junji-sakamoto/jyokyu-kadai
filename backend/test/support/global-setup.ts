import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { MySqlContainer, type StartedMySqlContainer } from '@testcontainers/mysql';

/**
 * 窓口のテスト（npm run test:e2e）の前に、使い捨ての MySQL を Docker で立ち上げる（docs/テスト設計/00_方針.md 1.1）。
 * - 手元の compose.yaml と同じ版・同じ起動オプション（文字コード、照合順序、UTC）にする
 * - ふだん使うデータベースには触らない
 * - 接続情報は環境変数で渡す（ConfigModule は、.env より環境変数を優先する）
 * - テーブルは prisma migrate deploy で作る（本番と同じ手順）
 */
let container: StartedMySqlContainer | undefined;

export async function setup(): Promise<void> {
  container = await new MySqlContainer('mysql:8.4.13')
    .withDatabase('jyokyukadai_test')
    .withUsername('test')
    .withUserPassword('test-password')
    .withRootPassword('test-root-password')
    .withCommand(['--character-set-server=utf8mb4', '--collation-server=utf8mb4_0900_ai_ci', '--default-time-zone=+00:00'])
    .start();

  process.env.MYSQL_DATABASE = container.getDatabase();
  process.env.MYSQL_USER = container.getUsername();
  process.env.MYSQL_PASSWORD = container.getUserPassword();
  process.env.DB_HOST = container.getHost();
  process.env.DB_PORT = String(container.getPort());
  process.env.ALLOWED_ORIGINS = 'http://localhost:5173';
  // JWT の鍵は、テストのたびにその場で作る（秘密の値をファイルに書かない）
  process.env.JWT_SECRET = randomBytes(48).toString('base64');
  // テストでは Cookie の Secure を付けない（HTTP で確かめるため）。付くことは別のテストで確かめる
  delete process.env.COOKIE_SECURE;

  execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy'], {
    env: process.env,
    stdio: 'inherit',
  });
}

export async function teardown(): Promise<void> {
  await container?.stop();
}
