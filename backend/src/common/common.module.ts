import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_PIPE } from '@nestjs/core';
import { ProblemDetailsFilter } from './errors/problem-details.filter.js';
import { OriginGuard } from './security/origin.guard.js';
import { createValidationPipe } from './validation/validation.pipe.js';

/**
 * どの窓口にも共通する仕組みを、アプリ全体に付ける。
 * AppModule が読み込むので、テストで AppModule を使うと、本番と同じ仕組みで動く。
 */
@Module({
  providers: [
    { provide: APP_PIPE, useFactory: createValidationPipe },
    { provide: APP_FILTER, useClass: ProblemDetailsFilter },
    // 送り元の確かめは、ログインの確かめ（段階1で足す）より先に行う
    { provide: APP_GUARD, useClass: OriginGuard },
  ],
})
export class CommonModule {}
