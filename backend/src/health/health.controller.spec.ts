import { HealthCheckService, PrismaHealthIndicator } from '@nestjs/terminus';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service.js';
import { HealthController } from './health.controller.js';

describe('HealthController', () => {
  it('データベースの ping を確かめ、その結果を返す', async () => {
    const prisma = {} as PrismaService;
    const result = { status: 'ok', info: { database: { status: 'up' } }, error: {}, details: {} };
    const pingCheck = vi.fn().mockResolvedValue({ database: { status: 'up' } });
    const check = vi.fn(async (indicators: Array<() => Promise<unknown>>) => {
      await Promise.all(indicators.map((indicator) => indicator()));
      return result;
    });

    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        { provide: HealthCheckService, useValue: { check } },
        { provide: PrismaHealthIndicator, useValue: { pingCheck } },
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    const controller = moduleRef.get(HealthController);

    await expect(controller.check()).resolves.toBe(result);
    expect(pingCheck).toHaveBeenCalledWith('database', prisma);
  });
});
