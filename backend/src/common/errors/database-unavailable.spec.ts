/**
 * 「データベースにつながらないエラーか」の見分けの単体テスト（#28）。
 * 実際の形は、MySQL を止めて確かめた：P2010 の中に、ドライバーのエラー 45028 と原因 ECONNREFUSED が入る。
 */
import { Prisma } from '../../generated/prisma/client.js';
import { isDatabaseUnavailable } from './database-unavailable.js';

const known = (code: string, meta?: Record<string, unknown>) =>
  new Prisma.PrismaClientKnownRequestError('x', { code, clientVersion: '7.10.1', meta });
const driver = (cause: Record<string, unknown>) => known('P2010', { driverAdapterError: { name: 'DriverAdapterError', cause } });

describe('isDatabaseUnavailable', () => {
  it('Prisma の初めの接続のエラーは、つながらない', () => {
    expect(isDatabaseUnavailable(new Prisma.PrismaClientInitializationError('x', '7.10.1'))).toBe(true);
  });

  it.each(['P1001', 'P1002', 'P1008', 'P1017', 'P2024'])('Prisma の %s は、つながらない', (code) => {
    expect(isDatabaseUnavailable(known(code))).toBe(true);
  });

  it('MySQL が止まっているときの実際の形（P2010、45028、ECONNREFUSED）は、つながらない', () => {
    expect(isDatabaseUnavailable(driver({ code: 45028, cause: 'connect ECONNREFUSED 127.0.0.1:3306' }))).toBe(true);
  });

  it.each([45012, 45009])('ドライバーのエラー %s は、つながらない', (code) => {
    expect(isDatabaseUnavailable(driver({ code }))).toBe(true);
  });

  it('ドライバーのエラーの番号が違っても、原因がネットワークのエラーなら、つながらない', () => {
    expect(isDatabaseUnavailable(driver({ code: 1, cause: 'connect ETIMEDOUT' }))).toBe(true);
  });

  it('重なり（P2002）は、つながらないエラーではない', () => {
    expect(isDatabaseUnavailable(known('P2002'))).toBe(false);
  });

  it('ドライバーのエラーでも、ネットワークと関係のないもの（文法の誤りなど）は、つながらないエラーではない', () => {
    expect(isDatabaseUnavailable(driver({ code: 1064, cause: 'You have an error in your SQL syntax' }))).toBe(false);
    expect(isDatabaseUnavailable(driver({ code: 1064 }))).toBe(false);
  });

  it('ドライバーのエラーの中身がないときは、つながらないエラーではない', () => {
    expect(isDatabaseUnavailable(known('P2010', { driverAdapterError: {} }))).toBe(false);
  });

  it('Prisma 以外のエラーは、つながらないエラーではない', () => {
    expect(isDatabaseUnavailable(new Error('ECONNREFUSED'))).toBe(false);
    expect(isDatabaseUnavailable(undefined)).toBe(false);
  });
});
