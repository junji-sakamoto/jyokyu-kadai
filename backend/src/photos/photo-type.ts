/** 受け付ける写真の形式（docs/機能定義書/05_写真.md 4.1） */
export interface PhotoType {
  /** S3 のキーに付ける拡張子 */
  extension: 'jpg' | 'png' | 'webp';
  /** S3 に保存するときの Content-Type */
  contentType: 'image/jpeg' | 'image/png' | 'image/webp';
  /** sharp で書き出し直すときの形式 */
  format: 'jpeg' | 'png' | 'webp';
}

const JPEG: PhotoType = { extension: 'jpg', contentType: 'image/jpeg', format: 'jpeg' };
const PNG: PhotoType = { extension: 'png', contentType: 'image/png', format: 'png' };
const WEBP: PhotoType = { extension: 'webp', contentType: 'image/webp', format: 'webp' };

const JPEG_SIGNATURE = [0xff, 0xd8, 0xff];
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
/** WebP は「RIFF」＋大きさの4バイト＋「WEBP」 */
const RIFF = [0x52, 0x49, 0x46, 0x46];
const WEBP_MARK = [0x57, 0x45, 0x42, 0x50];

function startsWith(data: Uint8Array, signature: number[], offset = 0): boolean {
  return data.length >= offset + signature.length && signature.every((byte, i) => data[offset + i] === byte);
}

/**
 * ファイルの中身の先頭のバイトで形式を見分ける（docs/機能定義書/05_写真.md 4.2）。
 * 拡張子やブラウザの知らせる種類は信じない。JPEG・PNG・WebP でなければ null
 */
export function detectPhotoType(data: Uint8Array): PhotoType | null {
  if (startsWith(data, JPEG_SIGNATURE)) return JPEG;
  if (startsWith(data, PNG_SIGNATURE)) return PNG;
  if (startsWith(data, RIFF) && startsWith(data, WEBP_MARK, 8)) return WEBP;
  return null;
}
