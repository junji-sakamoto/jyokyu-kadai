/**
 * 性能の確かめ（docs/テスト設計/07_性能.md、docs/非機能要件.md 2章）。npm run test:perf で流す。
 * - 見本のデータ（seed.ts）を入れ、一覧の問い合わせを EXPLAIN にかけて、索引が使われているかを確かめる
 * - 1回の一覧で出る問い合わせの数が、件数によらず決まっていること（N+1 がない）を確かめる
 * - 窓口が1秒以内に最初の20件を返すことを確かめる
 * 結果は表にしてコンソールに出す（07 に写す）。
 */
import { performance } from 'node:perf_hooks';
import type { INestApplication } from '@nestjs/common';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { encodeCursor, type KeysetCursor } from '../../src/common/pagination/keyset-cursor.js';
import { FollowsRepository } from '../../src/follows/follows.repository.js';
import { Prisma, PrismaClient } from '../../src/generated/prisma/client.js';
import type { PrismaService } from '../../src/prisma/prisma.service.js';
import { RepliesRepository } from '../../src/replies/replies.repository.js';
import { ReviewsRepository } from '../../src/reviews/reviews.repository.js';
import { createTestApp, TEST_ORIGIN } from '../support/create-test-app.js';
import { PERF_PASSWORD, PERF_VOLUME, perfUsername, seedPerfData } from './seed.js';

/** 1ページの件数（サービスと同じ20件。1件多く読んで続きがあるかを見る） */
const LIMIT = 21;
/** 窓口を何回ずつ頼むか */
const RUNS = 10;
/** 決めた速さ（非機能要件 2章） */
const BUDGET_MS = 1000;

interface CapturedQuery {
  query: string;
  params: string;
}

/** EXPLAIN の中の、1つの表の読み方 */
interface TableAccess {
  table: string;
  access: string;
  key: string | null;
  rows: number;
}

interface ExplainResult {
  tables: TableAccess[];
  filesort: boolean;
}

/** EXPLAIN FORMAT=JSON の木をたどり、表ごとの読み方と、並べ直し（filesort）があるかを集める */
function readExplain(json: unknown): ExplainResult {
  const tables: TableAccess[] = [];
  let filesort = false;
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    if (typeof node !== 'object' || node === null) return;
    const record = node as Record<string, unknown>;
    if (record.using_filesort === true) filesort = true;
    if (typeof record.table_name === 'string' && typeof record.access_type === 'string') {
      tables.push({
        table: record.table_name,
        access: record.access_type,
        key: typeof record.key === 'string' ? record.key : null,
        rows: Number(record.rows_examined_per_scan ?? 0),
      });
    }
    Object.values(record).forEach(walk);
  };
  walk(json);
  return { tables, filesort };
}

/** 見本のデータを入れる先。環境変数の接続先を使うときは、名前が _perf で終わるデータベースだけにする（ふだんのデータを消さないため） */
function assertSafeDatabase(): void {
  const database = process.env.MYSQL_DATABASE ?? '';
  if (process.env.PERF_USE_ENV_DB === '1' && !database.endsWith('_perf')) {
    throw new Error(`見本のデータは、名前が _perf で終わるデータベースにだけ入れます（今は ${database}）`);
  }
}

describe('性能（非機能要件 2章）', () => {
  let client: PrismaClient<'query'>;
  let app: INestApplication<App>;
  let cookie: string;
  const captured: CapturedQuery[] = [];
  const explainRows: Record<string, string | number>[] = [];
  const speedRows: Record<string, string | number>[] = [];

  /** fn の中で出た問い合わせを集める */
  async function capture(fn: () => Promise<unknown>): Promise<CapturedQuery[]> {
    captured.length = 0;
    await fn();
    return captured.splice(0);
  }

  async function explain(query: CapturedQuery): Promise<ExplainResult> {
    const params = JSON.parse(query.params) as unknown[];
    const rows = await client.$queryRawUnsafe<{ EXPLAIN: string }[]>(`EXPLAIN FORMAT=JSON ${query.query}`, ...params);
    return readExplain(JSON.parse(rows[0]?.EXPLAIN ?? '{}'));
  }

  /**
   * 一覧を1回読んで、出た問い合わせをすべて EXPLAIN にかける。
   * 表を全部読む（ALL）ことと、並べ直す（filesort）ことがないかを確かめ、結果の表に足す。
   * 1つ見つけても止めずに、すべての一覧を調べてから失敗にする（expect.soft）
   */
  async function checkList(name: string, fn: () => Promise<unknown>, maxQueries: number): Promise<void> {
    const queries = (await capture(fn)).filter((q) => /^\s*SELECT/i.test(q.query));
    expect.soft(queries.length, `${name} の問い合わせの数`).toBeLessThanOrEqual(maxQueries);
    for (const [i, query] of queries.entries()) {
      const result = await explain(query);
      for (const t of result.tables) {
        explainRows.push({
          一覧: i === 0 ? name : '',
          問い合わせ: i + 1,
          表: t.table,
          読み方: t.access,
          索引: t.key ?? '（なし）',
          読む行の見積もり: t.rows,
          並べ直し: result.filesort ? 'あり' : 'なし',
        });
        expect.soft(t.access, `${name} の ${t.table} を全部読んでいる`).not.toBe('ALL');
      }
      expect.soft(result.filesort, `${name} で並べ直している：${query.query}`).toBe(false);
    }
  }

  /** 窓口を RUNS 回頼み、真ん中の値と一番遅い値を出す。どれも決めた速さ以内か確かめる */
  async function measure(name: string, path: string): Promise<void> {
    const get = () => request(app.getHttpServer()).get(path).set('Cookie', cookie).expect(200);
    await get(); // 1回目は準備（接続を作るなど）なので数えない
    const times: number[] = [];
    for (let i = 0; i < RUNS; i += 1) {
      const start = performance.now();
      await get();
      times.push(performance.now() - start);
    }
    times.sort((a, b) => a - b);
    const median = ((times[RUNS / 2 - 1] ?? 0) + (times[RUNS / 2] ?? 0)) / 2;
    const max = times.at(-1) ?? 0;
    speedRows.push({
      窓口: name,
      道筋: path.replace(/cursor=[^&]+/, 'cursor=…'),
      真ん中_ms: Math.round(median),
      最も遅い_ms: Math.round(max),
    });
    expect(max, `${name} が ${BUDGET_MS}ms を超えた`).toBeLessThan(BUDGET_MS);
  }

  beforeAll(async () => {
    assertSafeDatabase();
    client = new PrismaClient({
      adapter: new PrismaMariaDb({
        host: process.env.DB_HOST ?? '127.0.0.1',
        port: Number(process.env.DB_PORT ?? '3306'),
        user: process.env.MYSQL_USER,
        password: process.env.MYSQL_PASSWORD,
        database: process.env.MYSQL_DATABASE,
        connectionLimit: 5,
        allowPublicKeyRetrieval: true,
      }),
      log: [{ emit: 'event', level: 'query' }],
    });
    client.$on('query', (event: Prisma.QueryEvent) => captured.push({ query: event.query, params: event.params }));
    await client.$connect();

    // 空のときだけ入れる（環境変数の接続先で、画面の確かめのために残したデータを使い回せるように）
    if ((await client.user.count()) === 0) {
      const start = performance.now();
      await seedPerfData(client as unknown as PrismaService);
      console.log(`見本のデータを入れた：${Math.round((performance.now() - start) / 1000)}秒`);
    }
    // 統計を新しくして、EXPLAIN の見積もりを今のデータに合わせる
    for (const table of ['users', 'reviews', 'helpfuls', 'replies', 'follows']) {
      await client.$executeRawUnsafe(`ANALYZE TABLE \`${table}\``);
    }
    captured.length = 0;

    app = await createTestApp();
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('Origin', TEST_ORIGIN)
      .send({ email: `${perfUsername(0)}@example.com`, password: PERF_PASSWORD })
      .expect(200);
    const cookies = res.headers['set-cookie'] as unknown as string[];
    cookie = (cookies.find((c) => c.startsWith('access_token=')) ?? '').split(';')[0] ?? '';
  });

  afterAll(async () => {
    if (explainRows.length > 0) console.table(explainRows);
    if (speedRows.length > 0) console.table(speedRows);
    await app?.close();
    await client?.$disconnect();
  });

  /** 見ている人（perf01）と、本棚・一覧を開く相手（perf02） */
  const viewer = async () => (await client.user.findUniqueOrThrow({ where: { username: perfUsername(0) } })).id;
  const owner = async () => (await client.user.findUniqueOrThrow({ where: { username: perfUsername(1) } })).id;

  /** 新しい順で skip 件目のレビューを続きの印にする（深いページを読むため） */
  async function deepCursor(where: Prisma.ReviewWhereInput, dateColumn: 'createdAt' | 'finishedAt', skip: number): Promise<KeysetCursor> {
    const row = await client.review.findFirstOrThrow({
      where,
      orderBy: [{ [dateColumn]: 'desc' }, { id: 'desc' }],
      skip,
      select: { id: true, createdAt: true, finishedAt: true },
    });
    return { createdAt: (dateColumn === 'finishedAt' ? row.finishedAt : row.createdAt) ?? row.createdAt, id: row.id };
  }

  it('PF-01 見本のデータの量が、非機能要件 2章のとおり', async () => {
    expect(await client.user.count()).toBe(PERF_VOLUME.users);
    expect(await client.review.count()).toBe(PERF_VOLUME.reviews);
    expect(await client.helpful.count()).toBe(PERF_VOLUME.helpfuls);
    expect(await client.reply.count()).toBe(PERF_VOLUME.replies);
    const follows = await client.follow.count();
    expect(follows).toBeGreaterThanOrEqual(PERF_VOLUME.users * 10);
    expect(follows).toBeLessThanOrEqual(PERF_VOLUME.users * 20);
  });

  it('PF-02 タイムライン・本棚・返信・フォローの一覧は、索引で読み、並べ直さず、件数によらず決まった数の問い合わせで済む', async () => {
    const prisma = client as unknown as PrismaService;
    const reviews = new ReviewsRepository(prisma);
    const replies = new RepliesRepository(prisma);
    const follows = new FollowsRepository(prisma);
    const me = await viewer();
    const other = await owner();

    // タイムライン（全体）：最初と、9000件目からの深いページ
    await checkList('タイムライン 全体', () => reviews.findPage(null, LIMIT, me), 3);
    const deep = await deepCursor({}, 'createdAt', 9000);
    await checkList('タイムライン 全体（9000件目から）', () => reviews.findPage(deep, LIMIT, me), 3);

    // タイムライン（フォロー中）：フォローしている人を読む問い合わせが1つ増える
    await checkList('タイムライン フォロー中', () => reviews.findPage(null, LIMIT, me, 'following'), 4);
    const followees = (await client.follow.findMany({ where: { followerId: me }, select: { followeeId: true } })).map((f) => f.followeeId);
    const deepFollowing = await deepCursor({ userId: { in: [me, ...followees] } }, 'createdAt', 1000);
    await checkList('タイムライン フォロー中（1000件目から）', () => reviews.findPage(deepFollowing, LIMIT, me, 'following'), 4);

    // 本棚
    await checkList('本棚 読書中', () => reviews.findShelfPage(other, 'READING', null, LIMIT, me), 3);
    await checkList('本棚 読了', () => reviews.findShelfPage(other, 'FINISHED', null, LIMIT, me), 3);
    const deepFinished = await deepCursor({ userId: other, status: 'FINISHED' }, 'finishedAt', 60);
    await checkList('本棚 読了（60件目から）', () => reviews.findShelfPage(other, 'FINISHED', deepFinished, LIMIT, me), 3);
    await checkList('本棚の件数', () => reviews.countShelves(other), 1);

    // 返信の一覧：返信のいちばん多いレビュー
    const busiest = await client.review.findFirstOrThrow({ orderBy: { replyCount: 'desc' }, select: { id: true } });
    await checkList('返信の一覧', () => replies.findPage(busiest.id, null, LIMIT), 2);

    // フォロー中・フォロワーの一覧と、つながりをまとめて調べる問い合わせ
    await checkList('フォロー中の一覧', () => follows.findFollowing(other, null, LIMIT), 2);
    await checkList('フォロワーの一覧', () => follows.findFollowers(other, null, LIMIT), 2);
    const listed = (await follows.findFollowing(other, null, LIMIT)).map((entry) => entry.user.id);
    await checkList('一覧の人とのつながり', () => follows.relationsOf(me, listed), 2);
    await checkList('フォロー数・フォロワー数', () => follows.countsOf(other), 2);
  });

  it('PF-03 窓口は、タイムライン・本棚・返信・フォローの一覧の最初の20件を1秒以内に返す。深いページも同じ', async () => {
    const other = perfUsername(1);
    const deep = encodeCursor(await deepCursor({}, 'createdAt', 9000));
    const otherId = await owner();
    const deepFinished = encodeCursor(await deepCursor({ userId: otherId, status: 'FINISHED' }, 'finishedAt', 60));
    const busiest = await client.review.findFirstOrThrow({ orderBy: { replyCount: 'desc' }, select: { id: true } });

    await measure('タイムライン 全体', '/api/reviews');
    await measure('タイムライン 全体（9000件目から）', `/api/reviews?cursor=${deep}`);
    await measure('タイムライン フォロー中', '/api/reviews?tab=following');
    await measure('プロフィール', `/api/users/${other}`);
    await measure('本棚 読書中', `/api/users/${other}/reviews?shelf=reading`);
    await measure('本棚 読了', `/api/users/${other}/reviews?shelf=finished`);
    await measure('本棚 読了（60件目から）', `/api/users/${other}/reviews?shelf=finished&cursor=${deepFinished}`);
    await measure('返信の一覧', `/api/reviews/${busiest.id}/replies`);
    await measure('フォロー中の一覧', `/api/users/${other}/following`);
    await measure('フォロワーの一覧', `/api/users/${other}/followers`);
  });
});
