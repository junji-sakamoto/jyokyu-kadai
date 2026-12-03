import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { User } from '../generated/prisma/client.js';

/** ログインのガード（JwtAuthGuard）が、頼みに入れたユーザー */
export type AuthenticatedRequest = Request & { user: User };

/** 窓口で、ログインしている人を受け取る。送られてきた ID ではなく、トークンから分かった人を使う（機能一覧 3.1） */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): User => context.switchToHttp().getRequest<AuthenticatedRequest>().user,
);
