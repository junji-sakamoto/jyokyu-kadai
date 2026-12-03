import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import bcrypt from 'bcryptjs';
import { AppException } from '../common/errors/app.exception.js';
import type { FieldErrors } from '../common/errors/error-code.js';
import { duplicatedFields, isUniqueViolation } from '../common/errors/prisma-errors.js';
import type { User } from '../generated/prisma/client.js';
import { UsersRepository } from '../users/users.repository.js';
import type { LoginDto } from './dto/login.dto.js';
import type { RegisterDto } from './dto/register.dto.js';
import { RefreshTokensRepository } from './refresh-tokens.repository.js';
import { REFRESH_TOKEN_TTL_MS, TokenService } from './token.service.js';

/** パスワードのハッシュの強さ（2の10乗回）。bcrypt の標準 */
const BCRYPT_ROUNDS = 10;
/** bcrypt が扱える長さ（バイト）。これを超えるパスワードは、比べずに「違います」とする（機能定義書 01 4.1） */
const BCRYPT_MAX_BYTES = 72;
/**
 * ないメールアドレスでログインしようとしたときに、比べる相手にする見本のハッシュ。
 * ないときにすぐ「違います」と返すと、応答の速さで「このメールアドレスは登録されている」と分かってしまうため、
 * あるときと同じだけ時間をかける（機能定義書 01 4.3）。
 */
const DUMMY_HASH = bcrypt.hashSync('this-is-not-a-real-password', BCRYPT_ROUNDS);

const DUPLICATE_MESSAGES = {
  email: 'このメールアドレスはすでに登録されています',
  username: 'このユーザー名はすでに使われています',
} as const;
const UNIQUE_FIELDS = ['email', 'username'] as const;

export interface IssuedTokens {
  accessToken: string;
  refreshToken: string;
}

export interface SignedIn {
  user: User;
  tokens: IssuedTokens;
}

/**
 * 新規登録・ログイン・トークンの出し直し・ログアウト（docs/機能定義書/01_新規登録とログイン.md）。
 */
@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersRepository,
    private readonly refreshTokens: RefreshTokensRepository,
    private readonly tokens: TokenService,
  ) {}

  /** F-11 新規登録。登録できたら、そのままログインした状態にする */
  async register(dto: RegisterDto): Promise<SignedIn> {
    const email = dto.email.trim().toLowerCase();
    const username = dto.username.trim().replace(/^@/, '');

    // メールと @ID の両方を先に調べ、重なった項目のエラーを一度に返す（機能定義書 01 4.2）
    const errors: FieldErrors = {};
    if (await this.users.findByEmail(email)) errors.email = [DUPLICATE_MESSAGES.email];
    if (await this.users.findByUsername(username)) errors.username = [DUPLICATE_MESSAGES.username];
    if (Object.keys(errors).length > 0) throw new AppException('DUPLICATE', errors);

    let user: User;
    try {
      user = await this.users.create({
        email,
        passwordHash: await bcrypt.hash(dto.password, BCRYPT_ROUNDS),
        username,
        displayName: username,
      });
    } catch (error) {
      // 調べたあとに、ほかの人が同時に同じものを登録したとき（データベースの「重ならない」制約で止まる）
      if (isUniqueViolation(error)) {
        const fields = duplicatedFields(error, UNIQUE_FIELDS);
        throw new AppException('DUPLICATE', Object.fromEntries(fields.map((field) => [field, [DUPLICATE_MESSAGES[field]]])));
      }
      throw error;
    }
    return { user, tokens: await this.issueTokens(user.id, randomUUID()) };
  }

  /** F-13 ログイン。どちらが違うかは教えない */
  async login(dto: LoginDto): Promise<SignedIn> {
    const user = await this.users.findByEmail(dto.email.trim().toLowerCase());
    if (Buffer.byteLength(dto.password, 'utf8') > BCRYPT_MAX_BYTES) throw new AppException('LOGIN_FAILED');
    const matched = await bcrypt.compare(dto.password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !matched) throw new AppException('LOGIN_FAILED');
    return { user, tokens: await this.issueTokens(user.id, randomUUID()) };
  }

  /**
   * F-13 トークンの出し直し。リフレッシュトークンは使うたびに取りかえる（ローテーション）。
   * 一度使ったトークンがもう一度来たら、盗まれたとみなし、そのログイン（family）のトークンをすべて使えなくする（機能定義書 01 4.3）。
   */
  async refresh(refreshToken: string | undefined): Promise<IssuedTokens> {
    if (!refreshToken) throw new AppException('TOKEN_INVALID');
    const record = await this.refreshTokens.findByHash(this.tokens.hashRefreshToken(refreshToken));
    if (!record) throw new AppException('TOKEN_INVALID');
    if (record.usedAt) {
      await this.refreshTokens.deleteFamily(record.familyId);
      throw new AppException('TOKEN_INVALID');
    }
    const now = new Date();
    if (record.expiresAt <= now) throw new AppException('TOKEN_INVALID');
    // 同時に2回使われたときは、片方だけが成功する。失敗したほうは、使い回しと同じに扱う
    if (!(await this.refreshTokens.markUsed(record.id, now))) {
      await this.refreshTokens.deleteFamily(record.familyId);
      throw new AppException('TOKEN_INVALID');
    }
    return this.issueTokens(record.userId, record.familyId);
  }

  /** F-14 ログアウト。そのログイン（family）のリフレッシュトークンをすべて消す。トークンがなくても、知らなくても成功する */
  async logout(refreshToken: string | undefined): Promise<void> {
    if (!refreshToken) return;
    const record = await this.refreshTokens.findByHash(this.tokens.hashRefreshToken(refreshToken));
    if (record) await this.refreshTokens.deleteFamily(record.familyId);
  }

  private async issueTokens(userId: bigint, familyId: string): Promise<IssuedTokens> {
    // トークンを出すたびに、その人の期限切れの行を片付ける（行がたまり続けないように。#38）
    await this.refreshTokens.deleteExpired(userId, new Date());
    const refreshToken = this.tokens.generateRefreshToken();
    await this.refreshTokens.create({
      userId,
      tokenHash: this.tokens.hashRefreshToken(refreshToken),
      familyId,
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
    });
    return { accessToken: await this.tokens.signAccessToken(userId), refreshToken };
  }
}
