import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import type { User } from '../generated/prisma/client.js';
import { toUserResponse, type UserResponse } from '../users/user.response.js';
import { clearAuthCookies, REFRESH_TOKEN_COOKIE, setAuthCookies } from './auth-cookies.js';
import { AuthService } from './auth.service.js';
import { CurrentUser } from './current-user.decorator.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import { Public } from './public.decorator.js';

/**
 * 新規登録とログインの窓口（docs/機能定義書/01_新規登録とログイン.md 7章）。
 * トークンは返事の本文には入れず、HttpOnly の Cookie で渡す。
 */
@ApiTags('auth')
@Controller('auth')
export class AuthController {
  private readonly secureCookie: boolean;

  constructor(
    private readonly auth: AuthService,
    config: ConfigService,
  ) {
    this.secureCookie = config.get<string>('COOKIE_SECURE') === 'true';
  }

  /** F-11 新規登録（201） */
  @Public()
  @Post('register')
  async register(@Body() dto: RegisterDto, @Res({ passthrough: true }) res: Response): Promise<UserResponse> {
    const { user, tokens } = await this.auth.register(dto);
    setAuthCookies(res, tokens, this.secureCookie);
    return toUserResponse(user);
  }

  /** F-13 ログイン（200。何も作らないので 201 ではない） */
  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response): Promise<UserResponse> {
    const { user, tokens } = await this.auth.login(dto);
    setAuthCookies(res, tokens, this.secureCookie);
    return toUserResponse(user);
  }

  /** F-13 トークンの出し直し（204）。失敗したら、2つの Cookie を消してから 401 を返す */
  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.NO_CONTENT)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    try {
      const tokens = await this.auth.refresh(this.refreshTokenOf(req));
      setAuthCookies(res, tokens, this.secureCookie);
    } catch (error) {
      clearAuthCookies(res, this.secureCookie);
      throw error;
    }
  }

  /** F-14 ログアウト（204）。アクセストークンが切れていても使える */
  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.auth.logout(this.refreshTokenOf(req));
    clearAuthCookies(res, this.secureCookie);
  }

  /** F-16 ログイン中のユーザーを知る（200。していなければガードが 401） */
  @Get('me')
  me(@CurrentUser() user: User): UserResponse {
    return toUserResponse(user);
  }

  private refreshTokenOf(req: Request): string | undefined {
    return (req.cookies as Record<string, string | undefined> | undefined)?.[REFRESH_TOKEN_COOKIE];
  }
}
