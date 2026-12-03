import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { AppException } from '../common/errors/app.exception.js';
import { UsersRepository } from '../users/users.repository.js';
import { ACCESS_TOKEN_COOKIE } from './auth-cookies.js';
import type { AuthenticatedRequest } from './current-user.decorator.js';
import { IS_PUBLIC } from './public.decorator.js';
import { TokenService } from './token.service.js';

/**
 * すべての窓口に付ける、ログインのガード（docs/機能定義書/01_新規登録とログイン.md 4.5）。
 * - @Public() の窓口だけは通す
 * - アクセストークンの Cookie がなければ 401（AUTH_REQUIRED）
 * - 正しくない、期限切れ、ユーザーが消えているときは 401（TOKEN_INVALID。画面はトークンを出し直す）
 * - 毎回ユーザーを読み直す（消されたユーザーのトークンを、期限まで使わせないため）
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: TokenService,
    private readonly users: UsersRepository,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [context.getHandler(), context.getClass()]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<Request>();
    const token = (request.cookies as Record<string, string | undefined> | undefined)?.[ACCESS_TOKEN_COOKIE];
    if (!token) throw new AppException('AUTH_REQUIRED');

    const userId = await this.tokens.verifyAccessToken(token);
    const user = userId === null ? null : await this.users.findById(userId);
    if (!user) throw new AppException('TOKEN_INVALID');

    (request as AuthenticatedRequest).user = user;
    return true;
  }
}
