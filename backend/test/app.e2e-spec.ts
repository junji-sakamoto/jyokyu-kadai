/**
 * /health の窓口テスト（#4）。#28 から、使い捨ての MySQL（Testcontainers）につなぐ。
 * データベースにつながらないときの 503 は、src/common/errors の単体テストで確かめる。
 */
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { createTestApp } from './support/create-test-app.js';

describe('GET /health (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('データベースにつながるとき、200 と status: ok を返す', async () => {
    const res = await request(app.getHttpServer()).get('/health').expect(200);
    expect(res.body).toMatchObject({ status: 'ok', info: { database: { status: 'up' } } });
  });
});
