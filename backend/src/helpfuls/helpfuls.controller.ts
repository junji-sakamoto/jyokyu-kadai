import { Controller, Delete, HttpCode, HttpStatus, Param, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { parseId } from '../common/validation/parse-id.js';
import type { User } from '../generated/prisma/client.js';
import { HelpfulsService, type HelpfulState } from './helpfuls.service.js';

/**
 * 参考になったの窓口（docs/機能定義書/03_参考になった.md 7章）。すべてログインが要る。
 * 付けるのは PUT、取り消すのは DELETE（どちらも何度送っても結果が同じ）。数を返すので、どちらも 200
 */
@ApiTags('helpfuls')
@Controller('reviews/:id/helpful')
export class HelpfulsController {
  constructor(private readonly helpfuls: HelpfulsService) {}

  /** F-41 付ける */
  @Put()
  mark(@CurrentUser() user: User, @Param('id') id: string): Promise<HelpfulState> {
    return this.helpfuls.mark(user.id, parseId(id));
  }

  /** F-42 取り消す */
  @Delete()
  @HttpCode(HttpStatus.OK)
  unmark(@CurrentUser() user: User, @Param('id') id: string): Promise<HelpfulState> {
    return this.helpfuls.unmark(user.id, parseId(id));
  }
}
