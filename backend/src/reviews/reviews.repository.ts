import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { TimelineTab } from './dto/list-reviews.query.js';
import type { ReadingStatus } from './reading-status.js';
import type { KeysetCursor } from '../common/pagination/keyset-cursor.js';

/** レビューと一緒に読む、書いた人の項目（画面に返す分だけ） */
const WITH_USER = { user: { select: { id: true, username: true, displayName: true } } } as const;

/** 書いた人の付いたレビュー */
export type ReviewWithUser = Prisma.ReviewGetPayload<{ include: typeof WITH_USER }>;

/** 見ている人が「参考になった」を付けたか（helpfulByMe）も付いたレビュー（機能定義書 03 4.3） */
export type ReviewForViewer = ReviewWithUser & { helpfulByMe: boolean };

/**
 * 書いた人と、見ている人の「参考になった」（あれば1行）を一緒に読む。
 * Prisma は、読んだレビューの ID でまとめて1回だけ helpfuls を調べる（1件ずつ調べない。データ設計 4.1。#59）
 */
const forViewer = (viewerId: bigint) => ({ ...WITH_USER, helpfuls: { where: { userId: viewerId }, select: { userId: true } } });

/**
 * キーセット方式の条件（データ設計 4.1）：続きの印の1件より古いもの。
 * column < ? OR (column = ? AND id < ?)。行の値の組で比べる書き方は、索引を使えないことがあるので分けて書く
 */
function olderThan(column: 'createdAt' | 'finishedAt', cursor: KeysetCursor): Prisma.ReviewWhereInput {
  return { OR: [{ [column]: { lt: cursor.createdAt } }, { [column]: cursor.createdAt, id: { lt: cursor.id } }] };
}

function toViewerForm({ helpfuls, ...review }: ReviewWithUser & { helpfuls: unknown[] }): ReviewForViewer {
  return { ...review, helpfulByMe: helpfuls.length > 0 };
}

/** 投稿・修正で書く項目 */
export interface ReviewContent {
  bookTitle: string;
  author: string | null;
  rating: number;
  status: ReadingStatus;
  body: string;
  finishedAt: Date | null;
  /** 写真の S3 キー（機能定義書 05）。修正で undefined なら、今の写真のまま */
  imageKey?: string | null;
}

/**
 * reviews の読み書き（docs/データ設計.md 2.3、4章）。
 * 書いた人かどうかの確かめはサービスで行う。消すときだけは、書いた人を条件に入れて1つの文で消す。
 */
@Injectable()
export class ReviewsRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * タイムライン（キーセット方式。データ設計 4.1）。新しい順に limit 件まで。
   * 続きの印があれば、その1件より古いもの：created_at < ? OR (created_at = ? AND id < ?)。
   * following なら、見ている人と、その人がフォローしている人のレビューだけ（user_id IN (…)。機能定義書 02 4.3、#86）
   */
  async findPage(cursor: KeysetCursor | null, limit: number, viewerId: bigint, tab: TimelineTab = 'all'): Promise<ReviewForViewer[]> {
    const authors = tab === 'following' ? { userId: { in: [viewerId, ...(await this.followeeIdsOf(viewerId))] } } : {};
    const rows = await this.prisma.review.findMany({
      where: { ...authors, ...(cursor ? olderThan('createdAt', cursor) : {}) },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
      include: forViewer(viewerId),
    });
    return rows.map(toViewerForm);
  }

  /**
   * 本棚（機能定義書 06 4.2）。その人の、そのステータスのレビューを limit 件まで。
   * 読書中は投稿した日時の新しい順、読了は読了した日時の新しい順（同じなら ID の大きい順）。
   * 続きの印の日時は、読書中なら投稿した日時、読了なら読了した日時
   */
  async findShelfPage(
    userId: bigint,
    status: ReadingStatus,
    cursor: KeysetCursor | null,
    limit: number,
    viewerId: bigint,
  ): Promise<ReviewForViewer[]> {
    const dateColumn = status === 'FINISHED' ? 'finishedAt' : 'createdAt';
    const rows = await this.prisma.review.findMany({
      where: { userId, status, ...(cursor ? olderThan(dateColumn, cursor) : {}) },
      orderBy: [{ [dateColumn]: 'desc' }, { id: 'desc' }],
      take: limit,
      include: forViewer(viewerId),
    });
    return rows.map(toViewerForm);
  }

  /** 本棚のタブの件数（機能定義書 06 4.1、4.2）。開いたときに数える */
  async countShelves(userId: bigint): Promise<{ readingCount: number; finishedCount: number }> {
    const groups = await this.prisma.review.groupBy({ by: ['status'], where: { userId }, _count: { _all: true } });
    const countOf = (status: ReadingStatus) => groups.find((group) => group.status === status)?._count._all ?? 0;
    return { readingCount: countOf('READING'), finishedCount: countOf('FINISHED') };
  }

  /** その人がフォローしている人の ID（タイムライン「フォロー中」のため） */
  private async followeeIdsOf(followerId: bigint): Promise<bigint[]> {
    const rows = await this.prisma.follow.findMany({ where: { followerId }, select: { followeeId: true } });
    return rows.map((row) => row.followeeId);
  }

  findById(id: bigint): Promise<ReviewWithUser | null> {
    return this.prisma.review.findUnique({ where: { id }, include: WITH_USER });
  }

  /** 詳細（見ている人が「参考になった」を付けたかも読む） */
  async findForViewer(id: bigint, viewerId: bigint): Promise<ReviewForViewer | null> {
    const review = await this.prisma.review.findUnique({ where: { id }, include: forViewer(viewerId) });
    return review && toViewerForm(review);
  }

  /** 作る。投稿した日時と読了の日時をそろえるため、createdAt はサービスが渡す */
  create(userId: bigint, content: ReviewContent, createdAt: Date): Promise<ReviewWithUser> {
    return this.prisma.review.create({ data: { ...content, userId, createdAt }, include: WITH_USER });
  }

  /**
   * 直す（修正とステータスの変更）。ステータスと読了の日時は1つの UPDATE で変わる（データ設計 4.4）。
   * 確かめたあとで消されていたら null
   */
  async update(id: bigint, data: Partial<ReviewContent> & { editedAt: Date }): Promise<ReviewWithUser | null> {
    try {
      return await this.prisma.review.update({ where: { id }, data, include: WITH_USER });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') return null;
      throw error;
    }
  }

  /**
   * 写真のキーも変えて直す（機能定義書 05 4.3）。読んだキーのままのときだけ書きかえ、置きかわった前のキーを返す。
   * 同じレビューの写真が同時に2回変えられても、それぞれが本当に置きかえたキーだけを返すので、
   * サービスがそれを消せば S3 に写真が消え残らない（#79）。書きかえる前に消されていたら null
   */
  async updateWithPhoto(
    id: bigint,
    data: Omit<Partial<ReviewContent>, 'imageKey'> & { editedAt: Date; imageKey: string | null },
  ): Promise<{ review: ReviewWithUser; previousImageKey: string | null } | null> {
    for (;;) {
      const current = await this.prisma.review.findUnique({ where: { id }, select: { imageKey: true } });
      if (!current) return null;
      // 書きかえと読み直しは1つのトランザクションにする（書きかえた行は終わるまで消されないので、読み直しで必ず見つかる）
      const review = await this.prisma.$transaction(async (tx) => {
        // 読んだあとでほかの頼みがキーを変えていたら、0件になるので読み直す
        const { count } = await tx.review.updateMany({ where: { id, imageKey: current.imageKey }, data });
        return count > 0 ? tx.review.findUnique({ where: { id }, include: WITH_USER }) : null;
      });
      if (review) return { review, previousImageKey: current.imageKey };
    }
  }

  /**
   * ステータスを変える（データ設計 4.4）。今のステータスが from のときだけ変える。
   * 同じ頼みが同時に2回届いても、2回目は何も変えない（読了の日時が2回書きかわらない。受け入れ条件 2章 10。#57）。
   * 変えたかどうかにかかわらず、今のレビューを返す。消されていたら null
   */
  async changeStatusFrom(
    id: bigint,
    from: ReadingStatus,
    data: { status: ReadingStatus; finishedAt: Date | null; editedAt: Date },
  ): Promise<ReviewWithUser | null> {
    await this.prisma.review.updateMany({ where: { id, status: from }, data });
    return this.findById(id);
  }

  /** 書いた人のレビューなら消して true。ないか他人のものなら false（データ設計 4.3。返信などは連鎖で消える） */
  async deleteOwn(id: bigint, userId: bigint): Promise<boolean> {
    const { count } = await this.prisma.review.deleteMany({ where: { id, userId } });
    return count > 0;
  }
}
