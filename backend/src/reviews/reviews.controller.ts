import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Put, Query, UseInterceptors } from '@nestjs/common';
import { NoFilesInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { AppException } from '../common/errors/app.exception.js';
import type { User } from '../generated/prisma/client.js';
import { ChangeStatusDto } from './dto/change-status.dto.js';
import { ListReviewsQuery } from './dto/list-reviews.query.js';
import { ReviewInputDto } from './dto/review-input.dto.js';
import { toReviewResponse, type ReviewPageResponse, type ReviewResponse } from './review.response.js';
import { ReviewsService } from './reviews.service.js';

/** BIGINT UNSIGNED の一番大きな値 */
const MAX_ID = 18_446_744_073_709_551_615n;

/** URL の ID を読む。数字でない、大きすぎる ID は、ないレビューと同じく 404 にする */
export function parseReviewId(text: string): bigint {
  if (/^\d{1,20}$/.test(text)) {
    const id = BigInt(text);
    if (id >= 1n && id <= MAX_ID) return id;
  }
  throw new AppException('NOT_FOUND');
}

/**
 * 読書レビューとタイムラインの窓口（docs/機能定義書/02_読書レビューとタイムライン.md 7章）。すべてログインが要る。
 * 投稿と修正は multipart/form-data で受け取る。写真は段階4で足すので、今はファイルを受け取らない（NoFilesInterceptor。#40）
 */
@ApiTags('reviews')
@Controller('reviews')
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  /** F-24、F-25 タイムライン（200） */
  @Get()
  async list(@Query() query: ListReviewsQuery): Promise<ReviewPageResponse> {
    const page = await this.reviews.list(query.cursor);
    return { items: page.items.map(toReviewResponse), nextCursor: page.nextCursor };
  }

  /** F-21 投稿（201） */
  @Post()
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(NoFilesInterceptor())
  async create(@CurrentUser() user: User, @Body() dto: ReviewInputDto): Promise<ReviewResponse> {
    return toReviewResponse(await this.reviews.create(user.id, dto));
  }

  /** F-26 詳細（200） */
  @Get(':id')
  async get(@Param('id') id: string): Promise<ReviewResponse> {
    return toReviewResponse(await this.reviews.get(parseReviewId(id)));
  }

  /** F-27 修正（200）。変えない項目も含めて、すべて送る */
  @Put(':id')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(NoFilesInterceptor())
  async update(@CurrentUser() user: User, @Param('id') id: string, @Body() dto: ReviewInputDto): Promise<ReviewResponse> {
    return toReviewResponse(await this.reviews.update(user.id, parseReviewId(id), dto));
  }

  /** F-28 ステータスの変更（200） */
  @Patch(':id/status')
  async changeStatus(@CurrentUser() user: User, @Param('id') id: string, @Body() dto: ChangeStatusDto): Promise<ReviewResponse> {
    return toReviewResponse(await this.reviews.changeStatus(user.id, parseReviewId(id), dto.status));
  }

  /** F-29 削除（204） */
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(@CurrentUser() user: User, @Param('id') id: string): Promise<void> {
    await this.reviews.delete(user.id, parseReviewId(id));
  }
}
