import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { parseId } from '../common/validation/parse-id.js';
import type { User } from '../generated/prisma/client.js';
import { ListRepliesQuery } from './dto/list-replies.query.js';
import { ReplyInputDto } from './dto/reply-input.dto.js';
import { toReplyResponse, type CreatedReplyResponse, type ReplyPageResponse } from './reply.response.js';
import { RepliesService } from './replies.service.js';

/** 返信の窓口（docs/機能定義書/04_返信.md 7章）。すべてログインが要る */
@ApiTags('replies')
@Controller()
export class RepliesController {
  constructor(private readonly replies: RepliesService) {}

  /** F-32 返信の一覧（200） */
  @Get('reviews/:id/replies')
  async list(@Param('id') id: string, @Query() query: ListRepliesQuery): Promise<ReplyPageResponse> {
    const page = await this.replies.list(parseId(id), query.cursor);
    return { items: page.items.map(toReplyResponse), nextCursor: page.nextCursor };
  }

  /** F-31 返信する（201）。作った返信と、新しい返信数を返す */
  @Post('reviews/:id/replies')
  async create(@CurrentUser() user: User, @Param('id') id: string, @Body() dto: ReplyInputDto): Promise<CreatedReplyResponse> {
    const { reply, replyCount } = await this.replies.create(user.id, parseId(id), dto.body);
    return { reply: toReplyResponse(reply), replyCount };
  }

  /** F-33 返信を消す（200）。新しい返信数を返すので 204 にしない */
  @Delete('replies/:id')
  @HttpCode(HttpStatus.OK)
  async delete(@CurrentUser() user: User, @Param('id') id: string): Promise<{ replyCount: number }> {
    return { replyCount: await this.replies.delete(user.id, parseId(id)) };
  }
}
