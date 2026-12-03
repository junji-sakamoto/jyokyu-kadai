import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';

/** アクセストークンの期限（15分）とリフレッシュトークンの期限（7日）。機能定義書 01 4.3 */
export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
export const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
/** HS256 の鍵は32バイト以上にする（短い鍵は推測されやすい） */
export const MIN_SECRET_BYTES = 32;

/**
 * ログインのトークンを作る・読む。
 * - アクセストークン：JWT（HS256）。sub にユーザーの ID（文字列）を入れる
 * - リフレッシュトークン：推測できない乱数。データベースには SHA-256 のハッシュだけを保存する
 */
@Injectable()
export class TokenService {
  private readonly secret: string;

  constructor(
    private readonly jwt: JwtService,
    config: ConfigService,
  ) {
    this.secret = config.getOrThrow<string>('JWT_SECRET');
    if (Buffer.byteLength(this.secret, 'utf8') < MIN_SECRET_BYTES) {
      throw new Error(`JWT_SECRET は${MIN_SECRET_BYTES}バイト以上にしてください（.env.example に作り方があります）`);
    }
  }

  signAccessToken(userId: bigint): Promise<string> {
    return this.jwt.signAsync(
      { sub: userId.toString() },
      { secret: this.secret, algorithm: 'HS256', expiresIn: ACCESS_TOKEN_TTL_SECONDS },
    );
  }

  /** 正しく期限内なら、ユーザーの ID。そうでなければ null */
  async verifyAccessToken(token: string): Promise<bigint | null> {
    try {
      const payload = await this.jwt.verifyAsync<{ sub?: unknown }>(token, { secret: this.secret, algorithms: ['HS256'] });
      return typeof payload.sub === 'string' && /^\d+$/.test(payload.sub) ? BigInt(payload.sub) : null;
    } catch {
      return null;
    }
  }

  generateRefreshToken(): string {
    return randomBytes(32).toString('base64url');
  }

  hashRefreshToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}
