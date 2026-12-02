// Prisma の道具（npx prisma ...）の設定。Prisma 7.10 から、このファイル名が標準になった（prisma.config.ts は古い名前）。
// 接続情報は、リポジトリの一番上の .env の MYSQL_* から組み立てる（同じ値を2か所に書かないため）。
// AWS や GitHub Actions では .env がないので、環境変数をそのまま使う。
import { existsSync } from 'node:fs';
import { defineConfig } from 'prisma/config';

const rootEnv = new URL('../.env', import.meta.url);
if (existsSync(rootEnv)) {
  process.loadEnvFile(rootEnv);
}

function databaseUrl(): string {
  const user = process.env.MYSQL_USER;
  const password = process.env.MYSQL_PASSWORD;
  const database = process.env.MYSQL_DATABASE;
  if (!user || !password || !database) {
    throw new Error('MYSQL_USER、MYSQL_PASSWORD、MYSQL_DATABASE を .env か環境変数に書いてください');
  }
  const host = process.env.DB_HOST ?? '127.0.0.1';
  const port = process.env.DB_PORT ?? '3306';
  return `mysql://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${host}:${port}/${encodeURIComponent(database)}`;
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url: databaseUrl(),
  },
});
