import { readFileSync } from 'node:fs';
import type { ConfigService } from '@nestjs/config';
import type { PrismaMariaDb } from '@prisma/adapter-mariadb';

/** MariaDB のドライバーに渡す接続の設定（文字列の形を除いたもの） */
export type MariaDbConfig = Exclude<ConstructorParameters<typeof PrismaMariaDb>[0], string>;

/**
 * データベース（MySQL）への接続の設定を、環境変数から組み立てる。
 * - DB_SSL_CA があれば（AWS の RDS）、その CA の証明書で相手を確かめる TLS でつなぐ。
 *   RDS for MySQL 8.4 は暗号化しない接続を断る（require_secure_transport。infra/storage.tf）
 * - なければ（手元・CI の Docker の MySQL）、暗号化しないでつなぐ。そのとき MySQL 8 の標準の認証
 *   （caching_sha2_password）は、サーバーの公開鍵を受け取る許可が要る（パソコンの中だけの接続に使う）
 */
export function connectionOptions(
  config: ConfigService,
  readFile: (path: string) => string = (path) => readFileSync(path, 'utf8'),
): MariaDbConfig {
  const base = {
    host: config.get<string>('DB_HOST', '127.0.0.1'),
    port: Number(config.get<string>('DB_PORT', '3306')),
    user: config.getOrThrow<string>('MYSQL_USER'),
    password: config.getOrThrow<string>('MYSQL_PASSWORD'),
    database: config.getOrThrow<string>('MYSQL_DATABASE'),
    connectionLimit: 5,
  };
  const caPath = config.get<string>('DB_SSL_CA');
  if (!caPath) {
    return { ...base, allowPublicKeyRetrieval: true };
  }
  return { ...base, ssl: { ca: readFile(caPath), rejectUnauthorized: true } };
}
