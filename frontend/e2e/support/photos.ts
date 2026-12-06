import { expect, type APIRequestContext, type Locator, type Page } from '@playwright/test'

/**
 * 段階4 写真の E2E で使う手伝い（docs/テスト設計/06_E2E.md。#75）。
 * 写真の見本は、横60・縦40 の小さな写真を文字（base64）にして持つ（画像のファイルをリポジトリに置かない）。
 * backend の sharp で作った
 */
const JPEG =
  '/9j/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wAARCAAoADwDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFgEBAQEAAAAAAAAAAAAAAAAAAAIF/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AigJZ4AAAAAAAAAAAAAAAAAAAAAD/2Q=='
const PNG =
  'iVBORw0KGgoAAAANSUhEUgAAADwAAAAoCAIAAAAt2Q6oAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAYklEQVRYhe2SwQkAQQyEQl72/59er4zJcoIFiDhZnmPqBlGaetG4B5bGPfYoUzeI0tSLxj2wNO6xR5m6QZSmXjTugaVxjz3K1A2iNPWicQ8sjXvsUaZuEKWpF417YGl+sccHjXMd++BHSDoAAAAASUVORK5CYII='
const WEBP = 'UklGRkgAAABXRUJQVlA4IDwAAABQAwCdASo8ACgAPrVaqE+nJSOiIqgA4BaJZwAAE/GOHwhFgAD+8IUP//xDn9bf9ynBd52Pb3olImEAAAA='

/** ファイルを選ぶ画面に渡す形（Playwright の setInputFiles） */
export interface PhotoFile {
  name: string
  mimeType: string
  buffer: Buffer
}

export const photos = {
  jpeg: (): PhotoFile => ({ name: 'cover.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(JPEG, 'base64') }),
  png: (): PhotoFile => ({ name: 'cover.png', mimeType: 'image/png', buffer: Buffer.from(PNG, 'base64') }),
  webp: (): PhotoFile => ({ name: 'cover.webp', mimeType: 'image/webp', buffer: Buffer.from(WEBP, 'base64') }),
  gif: (): PhotoFile => ({ name: 'anim.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF89a\x01\x00\x01\x00\x00\x00\x00;', 'latin1') }),
}

/** 写真の後ろを 0 で埋めて、ちょうど size バイトにする（ブラウザもサーバーも後ろの余りを読み飛ばす） */
export function padTo(photo: PhotoFile, size: number): PhotoFile {
  return { ...photo, name: `big-${size}.png`, buffer: Buffer.concat([photo.buffer, Buffer.alloc(size - photo.buffer.length)]) }
}

/** 5MB（5,242,880 バイト） */
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024

/** S-9 の写真の欄で、写真を選ぶ（「写真を選ぶ」「写真を変える」が開くファイルの画面に渡す） */
export async function choosePhoto(dialog: Locator, photo: PhotoFile): Promise<void> {
  await dialog.locator('#review-photo-input').setInputFiles(photo)
}

/** レビューの写真（代わりの文字は「『書籍名』の写真」） */
export const reviewPhoto = (scope: Page | Locator, bookTitle: string) => scope.getByRole('img', { name: `『${bookTitle}』の写真` })

/** 写真が読み込めて、出ていること（幅が0でない） */
export async function expectLoaded(img: Locator): Promise<void> {
  await expect(img).toBeVisible()
  await expect.poll(() => img.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
}

/** サーバーが今渡す写真の URL（なければ null） */
export async function photoUrlOf(request: APIRequestContext, id: string): Promise<string | null> {
  return ((await (await request.get(`/api/reviews/${id}`)).json()) as { photoUrl: string | null }).photoUrl
}

/** S3 の中の置き場所（署名を除いた URL のパス）。同じ写真かを比べるのに使う */
export const keyPath = (url: string | null) => (url ? new URL(url).pathname : null)

/** その写真が S3 にもうないこと（前の URL を開くと 404） */
export async function expectGoneFromS3(request: APIRequestContext, url: string): Promise<void> {
  expect((await request.get(url)).status()).toBe(404)
}
