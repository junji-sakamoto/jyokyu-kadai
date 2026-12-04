/**
 * PhotosService の単体テスト（docs/テスト設計/02_サービス.md PS-01〜08）。
 * S3 とのやり取り（PhotoStorage）はまね（vi.fn()）にする。写真は sharp でその場で作る
 */
import { Logger } from '@nestjs/common';
import sharp from 'sharp';
import { AppException } from '../common/errors/app.exception.js';
import type { PhotoStorage } from './photo-storage.js';
import { INVALID_PHOTO_MESSAGE, photoKey, PhotosService } from './photos.service.js';

const NOW = new Date('2026-12-05T01:00:00.000Z');

/** 横 40・縦 20 の写真。jpeg は、撮った場所（GPS）と向き（90度回す＝6）を入れる */
async function makePhoto(format: 'jpeg' | 'png' | 'webp'): Promise<Buffer> {
  const image = sharp({ create: { width: 40, height: 20, channels: 3, background: '#3366cc' } });
  if (format !== 'jpeg') return image.toFormat(format).toBuffer();
  return image
    .jpeg()
    .withExif({ IFD0: { Make: 'テスト用の端末' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '35/1 41/1 0/1' } })
    .withMetadata({ orientation: 6 })
    .toBuffer();
}

async function errorOf(promise: Promise<unknown>): Promise<AppException> {
  const error = await promise.catch((e: unknown) => e);
  expect(error).toBeInstanceOf(AppException);
  return error as AppException;
}

describe('PhotosService', () => {
  let storage: { put: ReturnType<typeof vi.fn>; delete: ReturnType<typeof vi.fn>; signedUrl: ReturnType<typeof vi.fn> };
  let service: PhotosService;
  let logError: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    storage = {
      put: vi.fn().mockResolvedValue(undefined),
      delete: vi.fn().mockResolvedValue(undefined),
      signedUrl: vi.fn().mockResolvedValue('https://s3.example/signed'),
    };
    service = new PhotosService(storage as unknown as PhotoStorage);
    logError = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  /** put に渡した [キー, 中身, Content-Type] */
  const putArgs = () => storage.put.mock.calls[0] as [string, Buffer, string];

  it.each([
    ['jpeg', 'jpg', 'image/jpeg'],
    ['png', 'png', 'image/png'],
    ['webp', 'webp', 'image/webp'],
  ] as const)('PS-01 %s は、決まった形のキーと Content-Type で保存し、キーを返す', async (format, extension, contentType) => {
    const key = await service.save(await makePhoto(format), NOW);
    expect(key).toMatch(new RegExp(`^reviews/2026/12/[0-9a-f]{32}\\.${extension}$`));
    const [savedKey, body, savedType] = putArgs();
    expect(savedKey).toBe(key);
    expect(savedType).toBe(contentType);
    expect((await sharp(body).metadata()).format).toBe(format);
  });

  it('PS-02 撮った場所（GPS）などの情報を取り除き、向きの情報は写真に反映する', async () => {
    const original = await makePhoto('jpeg');
    expect((await sharp(original).metadata()).exif).toBeDefined();
    await service.save(original, NOW);
    const saved = await sharp(putArgs()[1]).metadata();
    expect(saved.exif).toBeUndefined();
    expect(saved.orientation).toBeUndefined();
    // 90度回した形（横 20・縦 40）で保存される
    expect([saved.width, saved.height]).toEqual([20, 40]);
  });

  it.each([
    ['GIF', Buffer.from('GIF89a\x01\x00\x01\x00', 'latin1')],
    ['拡張子だけ .jpg にした文字のファイル', Buffer.from('これは写真ではない')],
  ])('PS-03 ほかの形式（%s）は VALIDATION_FAILED で、保存しない', async (_label, data) => {
    const error = await errorOf(service.save(data, NOW));
    expect(error.code).toBe('VALIDATION_FAILED');
    expect(error.errors).toEqual({ photo: [INVALID_PHOTO_MESSAGE] });
    expect(storage.put).not.toHaveBeenCalled();
  });

  it('PS-04 先頭のバイトは合っているが写真として読めないものも VALIDATION_FAILED', async () => {
    const broken = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('こわれた中身')]);
    const error = await errorOf(service.save(broken, NOW));
    expect(error.errors).toEqual({ photo: [INVALID_PHOTO_MESSAGE] });
    expect(storage.put).not.toHaveBeenCalled();
  });

  it('PS-05 S3 に保存できなければ SERVICE_UNAVAILABLE で、キーをログに残す', async () => {
    storage.put.mockRejectedValue(new Error('connect ECONNREFUSED'));
    expect((await errorOf(service.save(await makePhoto('png'), NOW))).code).toBe('SERVICE_UNAVAILABLE');
    expect(logError).toHaveBeenCalledWith(expect.stringMatching(/key=reviews\/2026\/12\/.+\.png Error: connect ECONNREFUSED/));
  });

  it('PS-06 写真を消す。消せなくてもエラーにせず、キーをログに残す', async () => {
    await service.remove('reviews/2026/12/a.jpg');
    expect(storage.delete).toHaveBeenCalledWith('reviews/2026/12/a.jpg');
    expect(logError).not.toHaveBeenCalled();

    storage.delete.mockRejectedValue('つながらない');
    await expect(service.remove('reviews/2026/12/b.jpg')).resolves.toBeUndefined();
    expect(logError).toHaveBeenCalledWith(expect.stringContaining('key=reviews/2026/12/b.jpg つながらない'));
  });

  it('PS-07 写真があれば期限付きの URL を返し、なければ null', async () => {
    expect(await service.urlFor('reviews/2026/12/a.jpg')).toBe('https://s3.example/signed');
    expect(storage.signedUrl).toHaveBeenCalledWith('reviews/2026/12/a.jpg');
    expect(await service.urlFor(null)).toBeNull();
    expect(storage.signedUrl).toHaveBeenCalledTimes(1);
  });

  it('PS-08 キーの年と月は世界標準時で、月は2けた。毎回ちがう文字列になる', () => {
    const type = { extension: 'jpg', contentType: 'image/jpeg', format: 'jpeg' } as const;
    // 日本時間では 2027年1月1日だが、世界標準時では 2026年12月31日
    expect(photoKey(type, new Date('2026-12-31T20:00:00.000Z'))).toMatch(/^reviews\/2026\/12\//);
    expect(photoKey(type, new Date('2027-03-01T00:00:00.000Z'))).toMatch(/^reviews\/2027\/03\//);
    expect(photoKey(type, NOW)).not.toBe(photoKey(type, NOW));
  });
});
