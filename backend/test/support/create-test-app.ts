import type { INestApplication, Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/common/configure-app.js';

/** 窓口のテストで使う送り元（ALLOWED_ORIGINS と同じ） */
export const TEST_ORIGIN = 'http://localhost:5173';

/**
 * 窓口のテスト用に、本番と同じ組み立て（AppModule と configureApp）でアプリを作る。
 * extraControllers：テストだけで使う窓口（共通の仕組みを確かめるため）
 */
export async function createTestApp(extraControllers: Type[] = []): Promise<INestApplication<App>> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
    controllers: extraControllers,
  }).compile();
  const app = moduleRef.createNestApplication<INestApplication<App>>();
  configureApp(app);
  await app.init();
  return app;
}
