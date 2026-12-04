import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Put, Query, UseInterceptors } from '@nestjs/common';
import { NoFilesInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { parseId } from '../common/validation/parse-id.js';
import type { User } from '../generated/prisma/client.js';
import { ChangeStatusDto } from './dto/change-status.dto.js';
import { ListReviewsQuery } from './dto/list-reviews.query.js';
import { ReviewInputDto } from './dto/review-input.dto.js';
import { toReviewResponse, type ReviewPageResponse, type ReviewResponse } from './review.response.js';
import { ReviewsService } from './reviews.service.js';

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
  async list(@CurrentUser() user: User, @Query() query: ListReviewsQuery): Promise<ReviewPageResponse> {
    const page = await this.reviews.list(user.id, query.cursor);
    return { items: page.items.map((review) => toReviewResponse(review)), nextCursor: page.nextCursor };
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
  async get(@CurrentUser() user: User, @Param('id') id: string): Promise<ReviewResponse> {
    return toReviewResponse(await this.reviews.get(user.id, parseId(id)));
  }

  /** F-27 修正（200）。変えない項目も含めて、すべて送る */
  @Put(':id')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(NoFilesInterceptor())
  async update(@CurrentUser() user: User, @Param('id') id: string, @Body() dto: ReviewInputDto): Promise<ReviewResponse> {
    return toReviewResponse(await this.reviews.update(user.id, parseId(id), dto));
  }

  /** F-28 ステータスの変更（200） */
  @Patch(':id/status')
  async changeStatus(@CurrentUser() user: User, @Param('id') id: string, @Body() dto: ChangeStatusDto): Promise<ReviewResponse> {
    return toReviewResponse(await this.reviews.changeStatus(user.id, parseId(id), dto.status));
  }

  /** F-29 削除（204） */
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(@CurrentUser() user: User, @Param('id') id: string): Promise<void> {
    await this.reviews.delete(user.id, parseId(id));
  }
}
