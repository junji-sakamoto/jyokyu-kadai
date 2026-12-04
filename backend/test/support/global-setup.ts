import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { CreateBucketCommand, S3Client } from '@aws-sdk/client-s3';
import { LocalstackContainer, type StartedLocalStackContainer } from '@testcontainers/localstack';
import { MySqlContainer, type StartedMySqlContainer } from '@testcontainers/mysql';

/**
 * 窓口のテスト（npm run test:e2e）の前に、使い捨ての MySQL と LocalStack（S3 のまね）を Docker で立ち上げる（docs/テスト設計/00_方針.md 1.1）。
 * - 手元の compose.yaml と同じ版・同じ起動オプション（文字コード、照合順序、UTC）にする
 * - ふだん使うデータベースには触らない
 * - 接続情報は環境変数で渡す（ConfigModule は、.env より環境変数を優先する）
 * - テーブルは prisma migrate deploy で作る（本番と同じ手順）
 * - LocalStack は compose.yaml と同じ版にし、写真のバケットを作る（#71）
 */
let container: StartedMySqlContainer | undefined;
let localstack: StartedLocalStackContainer | undefined;

/** テストで使う写真のバケット */
const TEST_BUCKET = 'jyokyu-kadai-test-images';

export async function setup(): Promise<void> {
  // 2つのコンテナは、同時に立ち上げる
  const startingS3 = new LocalstackContainer('localstack/localstack:4.14.0').withEnvironment({ SERVICES: 's3' }).start();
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

  localstack = await startingS3;
  process.env.S3_ENDPOINT = localstack.getConnectionUri();
  process.env.S3_BUCKET = TEST_BUCKET;
  process.env.AWS_REGION = 'ap-northeast-1';
  const s3 = new S3Client({
    region: 'ap-northeast-1',
    endpoint: process.env.S3_ENDPOINT,
    forcePathStyle: true,
    credentials: { accessKeyId: 'test', secretAccessKey: 'test' },
  });
  await s3.send(new CreateBucketCommand({ Bucket: TEST_BUCKET, CreateBucketConfiguration: { LocationConstraint: 'ap-northeast-1' } }));
  s3.destroy();

  execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy'], {
    env: process.env,
    stdio: 'inherit',
  });
}

export async function teardown(): Promise<void> {
  await Promise.all([container?.stop(), localstack?.stop()]);
}
