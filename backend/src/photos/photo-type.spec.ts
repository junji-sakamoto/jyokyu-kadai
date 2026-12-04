/**
 * 写真の形式の見分け方の単体テスト（docs/テスト設計/02_サービス.md PT-01〜04）
 */
import { detectPhotoType } from './photo-type.js';

const bytes = (...values: number[]) => new Uint8Array(values);
const ascii = (text: string) => new Uint8Array(Buffer.from(text, 'latin1'));

describe('detectPhotoType', () => {
  it('PT-01 JPEG・PNG・WebP を先頭のバイトで見分ける', () => {
    expect(detectPhotoType(bytes(0xff, 0xd8, 0xff, 0xe0))?.contentType).toBe('image/jpeg');
    expect(detectPhotoType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00))?.contentType).toBe('image/png');
    expect(detectPhotoType(ascii('RIFF\x10\x00\x00\x00WEBPVP8 '))).toEqual({
      extension: 'webp',
      contentType: 'image/webp',
      format: 'webp',
    });
  });

  it.each([
    ['GIF', ascii('GIF89a\x01\x00')],
    ['PDF', ascii('%PDF-1.7')],
    ['文字だけのファイル（拡張子だけ .jpg）', ascii('これは写真ではない')],
    ['RIFF だが WebP でない（WAV）', ascii('RIFF\x10\x00\x00\x00WAVEfmt ')],
  ])('PT-02 ほかの形式（%s）は null', (_label, data) => {
    expect(detectPhotoType(data)).toBeNull();
  });

  it('PT-03 先頭のバイトが1つ違うと null', () => {
    expect(detectPhotoType(bytes(0xff, 0xd8, 0xfe))).toBeNull();
    expect(detectPhotoType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0b))).toBeNull();
  });

  it('PT-04 先頭のバイトより短いファイルは null（空も）', () => {
    expect(detectPhotoType(bytes())).toBeNull();
    expect(detectPhotoType(bytes(0xff, 0xd8))).toBeNull();
    expect(detectPhotoType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a))).toBeNull();
    // RIFF と大きさはあるが、WEBP の途中で切れている
    expect(detectPhotoType(ascii('RIFF\x10\x00\x00\x00WEB'))).toBeNull();
  });
});
