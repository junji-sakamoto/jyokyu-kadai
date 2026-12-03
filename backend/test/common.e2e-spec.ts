/**
 * どの窓口にも共通する仕組みの窓口テスト（#28）。
 * - URL の先頭の /api と、/health の置き場所（docs/機能定義書/01_新規登録とログイン.md 2章）
 * - 送り元（Origin）の確認（同 4.7）
 * - 入力のチェックと、エラーの形（ProblemDetail と code。同 7.1）
 * テストだけで使う窓口（TestController）で確かめる。本物のアプリには入らない。
 */
import { Body, Controller, Get, INestApplication, Post } from '@nestjs/common';
import { IsString, Length } from 'class-validator';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { Public } from '../src/auth/public.decorator.js';
import { AppException } from '../src/common/errors/app.exception.js';
import { createTestApp, TEST_ORIGIN } from './support/create-test-app.js';

class EchoDto {
  @IsString({ message: '名前を入力してください' })
  @Length(1, 10, { message: '名前は1〜10文字で入力してください' })
  name!: string;
}

// 共通の仕組みだけを確かめるので、ログインなしで使える窓口にする（ログインの確かめは auth.e2e-spec.ts）
@Public()
@Controller('_test')
class TestController {
  @Post('echo')
  echo(@Body() dto: EchoDto) {
    return dto;
  }

  @Post('conflict')
  conflict() {
    throw new AppException('DUPLICATE', { email: ['このメールアドレスはすでに登録されています'] });
  }

  @Get('boom')
  boom() {
    throw new Error('秘密の中身を含む思いがけないエラー');
  }
}

describe('共通の仕組み (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await createTestApp([TestController]);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('URL の置き場所', () => {
    it('/health は /api の外にあり、データベースにつながれば 200 を返す', async () => {
      const res = await request(app.getHttpServer()).get('/health').expect(200);
      expect(res.body).toMatchObject({ status: 'ok', info: { database: { status: 'up' } } });
    });

    it('/api/health はない（404、NOT_FOUND）', async () => {
      const res = await request(app.getHttpServer()).get('/api/health').expect(404);
      expect(res.body.code).toBe('NOT_FOUND');
    });

    it('窓口は /api の下にある', async () => {
      await request(app.getHttpServer()).post('/api/_test/echo').set('Origin', TEST_ORIGIN).send({ name: 'a' }).expect(201);
      await request(app.getHttpServer()).post('/_test/echo').set('Origin', TEST_ORIGIN).send({ name: 'a' }).expect(404);
    });
  });

  describe('送り元（Origin）の確認', () => {
    it('許した送り元からの POST は通る', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/_test/echo')
        .set('Origin', TEST_ORIGIN)
        .send({ name: '山田' })
        .expect(201);
      expect(res.body).toEqual({ name: '山田' });
    });

    it('ほかの送り元からの POST は 403（ORIGIN_NOT_ALLOWED）', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/_test/echo')
        .set('Origin', 'https://evil.example')
        .send({ name: '山田' })
        .expect(403);
      expect(res.body).toMatchObject({ code: 'ORIGIN_NOT_ALLOWED', detail: 'この操作はできません' });
    });

    it('Origin のない POST も 403', async () => {
      const res = await request(app.getHttpServer()).post('/api/_test/echo').send({ name: '山田' }).expect(403);
      expect(res.body.code).toBe('ORIGIN_NOT_ALLOWED');
    });

    it('GET は Origin がなくても通る（データを変えないため）', async () => {
      await request(app.getHttpServer()).get('/health').expect(200);
    });
  });

  describe('入力のチェック', () => {
    it('ルールに合わないと 400（VALIDATION_FAILED）で、項目ごとの文言を返す', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/_test/echo')
        .set('Origin', TEST_ORIGIN)
        .send({ name: '12345678901' })
        .expect(400);
      expect(res.body).toMatchObject({
        code: 'VALIDATION_FAILED',
        detail: '入力に問題があります',
        errors: { name: ['名前は1〜10文字で入力してください'] },
      });
    });

    it('10文字ちょうどは通り、11文字は断る（境界値）', async () => {
      await request(app.getHttpServer()).post('/api/_test/echo').set('Origin', TEST_ORIGIN).send({ name: '1234567890' }).expect(201);
      await request(app.getHttpServer()).post('/api/_test/echo').set('Origin', TEST_ORIGIN).send({ name: '12345678901' }).expect(400);
    });

    it('知らない項目を送ると 400 で「知らない項目です」', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/_test/echo')
        .set('Origin', TEST_ORIGIN)
        .send({ name: '山田', isAdmin: true })
        .expect(400);
      expect(res.body.errors).toEqual({ isAdmin: ['知らない項目です'] });
    });

    it('JSON として読めない本文は 400（BAD_REQUEST）', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/_test/echo')
        .set('Origin', TEST_ORIGIN)
        .set('Content-Type', 'application/json')
        .send('{"name": ')
        .expect(400);
      expect(res.body.code).toBe('BAD_REQUEST');
    });
  });

  describe('エラーの形（ProblemDetail）', () => {
    it('ProblemDetail の形で、Content-Type は application/problem+json', async () => {
      const res = await request(app.getHttpServer()).get('/api/no-such-path').expect(404);
      expect(res.headers['content-type']).toMatch(/^application\/problem\+json/);
      expect(res.body).toEqual({
        type: 'about:blank',
        title: 'Not Found',
        status: 404,
        detail: '見つかりません',
        instance: '/api/no-such-path',
        code: 'NOT_FOUND',
      });
    });

    it('AppException の errors を、そのまま返す（409、DUPLICATE）', async () => {
      const res = await request(app.getHttpServer()).post('/api/_test/conflict').set('Origin', TEST_ORIGIN).expect(409);
      expect(res.body).toMatchObject({
        code: 'DUPLICATE',
        errors: { email: ['このメールアドレスはすでに登録されています'] },
      });
    });

    it('思いがけないエラーは 500（INTERNAL_ERROR）で errorId を付け、中身は返さない', async () => {
      const res = await request(app.getHttpServer()).get('/api/_test/boom').expect(500);
      expect(res.body).toMatchObject({ code: 'INTERNAL_ERROR', detail: '処理できませんでした。もう一度お試しください' });
      expect(res.body.errorId).toMatch(/^[0-9a-f-]{36}$/);
      expect(JSON.stringify(res.body)).not.toContain('秘密');
    });
  });
});
