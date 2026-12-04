import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { parseId } from '../common/validation/parse-id.js';
import type { User } from '../generated/prisma/client.js';
import { PhotosService } from '../photos/photos.service.js';
import { ChangeStatusDto } from './dto/change-status.dto.js';
import { ListReviewsQuery } from './dto/list-reviews.query.js';
import { ReviewInputDto } from './dto/review-input.dto.js';
import { toReviewResponse, type ReviewPageResponse, type ReviewResponse } from './review.response.js';
import type { ReviewForViewer, ReviewWithUser } from './reviews.repository.js';
import { ReviewsService } from './reviews.service.js';

/** 写真の大きさの上限（5MB。docs/機能定義書/05_写真.md 4.1） */
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

/**
 * 写真（photo）を1つだけ、メモリに受け取る。5MB を超えたら、読み終える前に止めて 413 にする（Multer の上限。05 7章）。
 * photo 以外の名前のファイルや、2つ目のファイルは 400
 */
const PhotoInterceptor = FileInterceptor('photo', { limits: { fileSize: MAX_PHOTO_BYTES, files: 1 } });

/**
 * 読書レビューとタイムラインの窓口（docs/機能定義書/02_読書レビューとタイムライン.md 7章）。すべてログインが要る。
 * 投稿と修正は multipart/form-data で受け取り、写真も一緒に受け取る（docs/機能定義書/05_写真.md 7章。#71）
 */
@ApiTags('reviews')
@Controller('reviews')
export class ReviewsController {
  constructor(
    private readonly reviews: ReviewsService,
    private readonly photos: PhotosService,
  ) {}

  /** F-24、F-25 タイムライン（200） */
  @Get()
  async list(@CurrentUser() user: User, @Query() query: ListReviewsQuery): Promise<ReviewPageResponse> {
    const page = await this.reviews.list(user.id, query.cursor);
    return { items: await Promise.all(page.items.map((review) => this.present(review))), nextCursor: page.nextCursor };
  }

  /** F-21 投稿（201） */
  @Post()
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(PhotoInterceptor)
  async create(
    @CurrentUser() user: User,
    @Body() dto: ReviewInputDto,
    @UploadedFile() photo?: Express.Multer.File,
  ): Promise<ReviewResponse> {
    return this.present(await this.reviews.create(user.id, dto, photo?.buffer));
  }

  /** F-26 詳細（200） */
  @Get(':id')
  async get(@CurrentUser() user: User, @Param('id') id: string): Promise<ReviewResponse> {
    return this.present(await this.reviews.get(user.id, parseId(id)));
  }

  /** F-27 修正（200）。変えない項目も含めて、すべて送る */
  @Put(':id')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(PhotoInterceptor)
  async update(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: ReviewInputDto,
    @UploadedFile() photo?: Express.Multer.File,
  ): Promise<ReviewResponse> {
    return this.present(await this.reviews.update(user.id, parseId(id), dto, photo?.buffer));
  }

  /** F-28 ステータスの変更（200） */
  @Patch(':id/status')
  async changeStatus(@CurrentUser() user: User, @Param('id') id: string, @Body() dto: ChangeStatusDto): Promise<ReviewResponse> {
    return this.present(await this.reviews.changeStatus(user.id, parseId(id), dto.status));
  }

  /** F-29 削除（204） */
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(@CurrentUser() user: User, @Param('id') id: string): Promise<void> {
    await this.reviews.delete(user.id, parseId(id));
  }

  /** 画面に返す形にする。写真があれば、期限付きの URL を付ける */
  private async present(review: ReviewWithUser | ReviewForViewer): Promise<ReviewResponse> {
    return toReviewResponse(review, await this.photos.urlFor(review.imageKey));
  }
}
