import { randomBytes } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import sharp from 'sharp';
import { AppException } from '../common/errors/app.exception.js';
import { detectPhotoType, type PhotoType } from './photo-type.js';
import { PhotoStorage } from './photo-storage.js';

/** 形式が違う、または写真として読めないときの文言（docs/機能定義書/05_写真.md 5章） */
export const INVALID_PHOTO_MESSAGE = '写真は JPEG、PNG、WebP のどれかにしてください';

/**
 * レビューの写真（docs/機能定義書/05_写真.md）。
 * 確かめる、位置情報などを取り除く、S3 に保存する、消す、見せる URL を作る。S3 とのやり取りは PhotoStorage に任せる
 */
@Injectable()
export class PhotosService {
  private readonly logger = new Logger(PhotosService.name);

  constructor(private readonly storage: PhotoStorage) {}

  /**
   * F-51、F-52 写真を確かめて S3 に保存し、キーを返す。
   * - 形式は先頭のバイトで見分ける。JPEG・PNG・WebP でなければ 400（4.2）
   * - sharp で読み直して書き出し、撮った場所（GPS）などの情報を取り除く。向きの情報だけは、先に写真へ反映する（4.1）
   * - S3 に保存できなければ 503
   */
  async save(data: Uint8Array, now = new Date()): Promise<string> {
    const type = detectPhotoType(data);
    if (!type) throw invalidPhoto();
    const cleaned = await clean(data, type);
    const key = photoKey(type, now);
    try {
      await this.storage.put(key, cleaned, type.contentType);
    } catch (error) {
      this.logger.error(`写真を S3 に保存できませんでした key=${key} ${describe(error)}`);
      throw new AppException('SERVICE_UNAVAILABLE');
    }
    return key;
  }

  /**
   * F-55 S3 の写真を消す。データベースの変更のあとで呼ぶ（4.6）。
   * 消せなかったときは、利用者にはエラーを出さず、あとで手で消せるようにキーをログに残す
   */
  async remove(key: string): Promise<void> {
    try {
      await this.storage.delete(key);
    } catch (error) {
      this.logger.error(`写真を S3 から消せませんでした（手で消してください） key=${key} ${describe(error)}`);
    }
  }

  /** F-53 写真を見せる期限付きの URL。写真がなければ null（4.4） */
  async urlFor(key: string | null): Promise<string | null> {
    return key === null ? null : this.storage.signedUrl(key);
  }
}

function invalidPhoto(): AppException {
  return new AppException('VALIDATION_FAILED', { photo: [INVALID_PHOTO_MESSAGE] });
}

/**
 * sharp で読み直して、同じ形式で書き出す。sharp は、何も指定しなければ EXIF（位置情報を含む）などを書き出さない。
 * 先頭のバイトが合っていても、写真として読めなければ形式の誤りにする（4.2）
 */
async function clean(data: Uint8Array, type: PhotoType): Promise<Buffer> {
  try {
    return await sharp(data).autoOrient().toFormat(type.format).toBuffer();
  } catch {
    throw invalidPhoto();
  }
}

/** S3 のキー：reviews/{年}/{月}/{ランダムな文字列}.{拡張子}。利用者のファイル名は使わない（4.1） */
export function photoKey(type: PhotoType, now: Date): string {
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  return `reviews/${now.getUTCFullYear()}/${month}/${randomBytes(16).toString('hex')}.${type.extension}`;
}

function describe(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}
