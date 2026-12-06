import { Injectable } from '@nestjs/common';
import { AppException } from '../common/errors/app.exception.js';
import { PhotosService } from '../photos/photos.service.js';
import type { ReviewInputDto } from './dto/review-input.dto.js';
import type { ReadingStatus } from './reading-status.js';
import { decodeCursor, encodeCursor } from './review-cursor.js';
import { ReviewsRepository, type ReviewForViewer, type ReviewWithUser } from './reviews.repository.js';

/** タイムラインに一度に出す数（docs/機能定義書/02_読書レビューとタイムライン.md 4.4） */
export const PAGE_SIZE = 20;

export interface ReviewPage {
  items: ReviewForViewer[];
  nextCursor: string | null;
}

/**
 * 読書レビュー（docs/機能定義書/02_読書レビューとタイムライン.md 4章）。
 * 修正、ステータスの変更、削除は、書いた人だけができる。他人のレビューは、あるかどうかを知られないように NOT_FOUND にする（4.9）
 */
@Injectable()
export class ReviewsService {
  constructor(
    private readonly reviews: ReviewsRepository,
    private readonly photos: PhotosService,
  ) {}

  /** F-24、F-25 タイムライン「全体」。1件多く読み、続きがあるかを知る。viewerId は見ている人（helpfulByMe のため） */
  async list(viewerId: bigint, cursorText?: string): Promise<ReviewPage> {
    const cursor = cursorText === undefined ? null : decodeCursor(cursorText);
    const rows = await this.reviews.findPage(cursor, PAGE_SIZE + 1, viewerId);
    const items = rows.slice(0, PAGE_SIZE);
    // 21件目があるときだけ、20件目を続きの印にする
    const last = rows.length > PAGE_SIZE ? items.at(-1) : undefined;
    return { items, nextCursor: last ? encodeCursor(last) : null };
  }

  /** F-26 レビューの詳細 */
  async get(viewerId: bigint, id: bigint): Promise<ReviewForViewer> {
    const review = await this.reviews.findForViewer(id, viewerId);
    if (!review) throw new AppException('NOT_FOUND');
    return review;
  }

  /**
   * F-21 投稿。書いた人は、送られてきた値ではなくログインしている人。読了なら、読了の日時は投稿した日時と同じ（4.1）。
   * 写真があれば、先に S3 に保存してからレビューを保存する。レビューを保存できなければ、置いた写真を消す（機能定義書 05 4.1）
   */
  async create(userId: bigint, input: ReviewInputDto, photo?: Uint8Array): Promise<ReviewWithUser> {
    // 外す写真はまだないので、removePhoto は修正のときだけ受け付ける
    if (input.removePhoto) throw new AppException('BAD_REQUEST');
    const now = new Date();
    const imageKey = photo ? await this.photos.save(photo, now) : null;
    return this.withPhotoUndo(imageKey, () =>
      this.reviews.create(userId, { ...this.contentOf(input), finishedAt: input.status === 'FINISHED' ? now : null, imageKey }, now),
    );
  }

  /**
   * F-27 修正。edited_at を今にする（4.6）。写真は、送られてきたものに差しかえるか、removePhoto で外す（機能定義書 05 4.3）。
   * どちらも、データベースを変えられたあとで、古い写真を S3 から消す（先に消すと、変えられなかったときに写真のないレビューが残る）。
   * 消す古い写真は、確かめたときに読んだものではなく、リポジトリが本当に置きかえたもの（同時に変えられても消え残らない。#79）
   */
  async update(userId: bigint, id: bigint, input: ReviewInputDto, photo?: Uint8Array): Promise<ReviewWithUser> {
    if (photo && input.removePhoto) throw new AppException('BAD_REQUEST');
    const review = await this.findOwn(userId, id);
    const now = new Date();
    const newKey = photo ? await this.photos.save(photo, now) : null;
    const content = { ...this.contentOf(input), finishedAt: finishedAtFor(review, input.status, now), editedAt: now };
    // 写真を変えないときは、image_key に触らない
    if (!newKey && !input.removePhoto) return this.save(id, content);
    const { review: updated, previousImageKey } = await this.withPhotoUndo(newKey, () =>
      this.saveWithPhoto(id, { ...content, imageKey: newKey }),
    );
    if (previousImageKey) await this.photos.remove(previousImageKey);
    return updated;
  }

  /**
   * F-28 ステータスの変更。今と同じなら何も変えない（2回押しても読了の日時が変わらない。4.7）。
   * 確かめてから変えるまでのあいだに、同じ頼みが先に変えていたら、それを返す（同時に2回届いたとき。#57）
   */
  async changeStatus(userId: bigint, id: bigint, status: ReadingStatus): Promise<ReviewWithUser> {
    const review = await this.findOwn(userId, id);
    if (review.status === status) return review;
    const now = new Date();
    const updated = await this.reviews.changeStatusFrom(id, review.status, {
      status,
      finishedAt: finishedAtFor(review, status, now),
      editedAt: now,
    });
    if (!updated) throw new AppException('NOT_FOUND');
    return updated;
  }

  /** F-29 削除（4.8）。データベースから消せたあとで、S3 の写真を消す（データ設計 4.3） */
  async delete(userId: bigint, id: bigint): Promise<void> {
    const review = await this.findOwn(userId, id);
    if (!(await this.reviews.deleteOwn(id, userId))) throw new AppException('NOT_FOUND');
    if (review.imageKey) await this.photos.remove(review.imageKey);
  }

  private async findOwn(userId: bigint, id: bigint): Promise<ReviewWithUser> {
    const review = await this.reviews.findById(id);
    if (!review || review.userId !== userId) throw new AppException('NOT_FOUND');
    return review;
  }

  /** 直す。確かめたあとで消されていたら NOT_FOUND */
  private async save(id: bigint, data: Parameters<ReviewsRepository['update']>[1]): Promise<ReviewWithUser> {
    const updated = await this.reviews.update(id, data);
    if (!updated) throw new AppException('NOT_FOUND');
    return updated;
  }

  /** 写真のキーも変えて直し、置きかえた前のキーも返す。確かめたあとで消されていたら NOT_FOUND */
  private async saveWithPhoto(
    id: bigint,
    data: Parameters<ReviewsRepository['updateWithPhoto']>[1],
  ): Promise<{ review: ReviewWithUser; previousImageKey: string | null }> {
    const updated = await this.reviews.updateWithPhoto(id, data);
    if (!updated) throw new AppException('NOT_FOUND');
    return updated;
  }

  /** レビューを保存する。失敗したら、先に S3 に置いた写真（key）を消してから、エラーをそのまま投げる（機能定義書 05 4.6） */
  private async withPhotoUndo<T>(key: string | null, write: () => Promise<T>): Promise<T> {
    try {
      return await write();
    } catch (error) {
      if (key) await this.photos.remove(key);
      throw error;
    }
  }

  private contentOf(input: ReviewInputDto) {
    return {
      bookTitle: input.bookTitle,
      author: input.author ?? null,
      rating: input.rating,
      status: input.status,
      body: input.body,
    };
  }
}

/**
 * 新しいステータスのときの読了の日時（4.6、4.7）。
 * 読書中にするなら空。読了のままなら今の日時を残す。読書中から読了にするなら今
 */
export function finishedAtFor(current: Pick<ReviewWithUser, 'status' | 'finishedAt'>, next: ReadingStatus, now: Date): Date | null {
  if (next === 'READING') return null;
  return current.status === 'FINISHED' ? current.finishedAt : now;
}
