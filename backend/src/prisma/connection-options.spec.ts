/**
 * データベースへの接続の設定の単体テスト（#98）。根拠：docs/非機能要件.md 6章、infra の RDS（TLS が必須）
 */
import type { ConfigService } from '@nestjs/config';
import { connectionOptions } from './connection-options.js';

const configWith = (values: Record<string, string>) =>
  ({
    get: (key: string, fallback?: string) => values[key] ?? fallback,
    getOrThrow: (key: string) => {
      if (!(key in values)) throw new Error(`${key} がない`);
      return values[key];
    },
  }) as unknown as ConfigService;

const required = { MYSQL_USER: 'u', MYSQL_PASSWORD: 'p', MYSQL_DATABASE: 'd' };

describe('connectionOptions', () => {
  it('DC-01 DB_SSL_CA がなければ、手元の形（127.0.0.1:3306、暗号化なし、公開鍵の受け取りを許す）', () => {
    const readFile = vi.fn();
    expect(connectionOptions(configWith(required), readFile)).toEqual({
      host: '127.0.0.1',
      port: 3306,
      user: 'u',
      password: 'p',
      database: 'd',
      connectionLimit: 5,
      allowPublicKeyRetrieval: true,
    });
    expect(readFile).not.toHaveBeenCalled();
  });

  it('DC-02 DB_SSL_CA があれば、そのファイルの CA で相手を確かめる TLS にし、公開鍵の受け取りは許さない', () => {
    const readFile = vi.fn().mockReturnValue('CA の中身');
    const options = connectionOptions(
      configWith({ ...required, DB_HOST: 'db.example', DB_PORT: '3307', DB_SSL_CA: '/app/certs/rds.pem' }),
      readFile,
    );
    expect(readFile).toHaveBeenCalledWith('/app/certs/rds.pem');
    expect(options).toMatchObject({ host: 'db.example', port: 3307, ssl: { ca: 'CA の中身', rejectUnauthorized: true } });
    expect(options).not.toHaveProperty('allowPublicKeyRetrieval');
  });

  it('DC-03 利用者・パスワード・データベース名のどれかがなければ、起動を止める', () => {
    expect(() => connectionOptions(configWith({ MYSQL_USER: 'u', MYSQL_PASSWORD: 'p' }))).toThrow('MYSQL_DATABASE');
  });
});
