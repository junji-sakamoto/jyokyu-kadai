import { expect, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test'

/**
 * README の動画を撮るための手伝い（#130。playwright.config.demo.ts）。
 * - 字幕は、画面の下に帯として出す。録画にそのまま写るので、字幕と動きの時刻がずれない
 * - 録画にはマウスの矢印が写らないので、矢印の代わりの丸を出し、押した所を光らせる
 * - 人が操作しているように見えるよう、マウスはゆっくり動かし、短い文字は1文字ずつ打つ
 */

/** 録画した動画（webm）を置く場所。scripts/demo-video-convert.mjs が MP4 と GIF にする */
export const RAW_DIR = 'test-results/demo-video'

/** 見本のデータのユーザー（backend/scripts/demo-seed.mjs） */
export const DEMO_PASSWORD = 'demo-password-1'
export const demoEmail = (username: string) => `${username}@example.com`

export const DESKTOP = { width: 1280, height: 720 }
export const MOBILE = { width: 390, height: 844 }

/** ページが読み込まれるたびに、字幕の帯と矢印の代わりの丸を作る（画面の移り変わりのあとも残す） */
function overlay() {
  const install = () => {
    if (document.getElementById('demo-caption')) return
    const style = document.createElement('style')
    style.textContent = `
      #demo-caption { position: fixed; left: 50%; bottom: 96px; transform: translateX(-50%); z-index: 2147483647;
        max-width: calc(100% - 32px); box-sizing: border-box; padding: 10px 22px; border-radius: 10px;
        background: rgba(20, 20, 20, 0.82); color: #fff; font: 600 22px/1.5 'Yu Gothic UI', 'Meiryo', sans-serif;
        text-align: center; pointer-events: none; transition: opacity .2s; }
      #demo-caption:empty { opacity: 0; }
      #demo-caption.low { bottom: 16px; }
      @media (max-width: 600px) { #demo-caption { font-size: 16px; bottom: 16px; padding: 8px 14px; } }
      #demo-cursor { position: fixed; left: 0; top: 0; z-index: 2147483646; width: 22px; height: 22px; margin: -11px 0 0 -11px;
        border-radius: 50%; background: rgba(230, 80, 40, 0.45); border: 2px solid rgba(230, 80, 40, 0.9);
        pointer-events: none; transition: transform .12s; }
      #demo-cursor.down { transform: scale(0.6); background: rgba(230, 80, 40, 0.8); }`
    document.head.append(style)
    const band = document.createElement('div')
    band.id = 'demo-caption'
    band.textContent = sessionStorage.getItem('demo-caption') ?? ''
    band.classList.toggle('low', !!sessionStorage.getItem('demo-caption-low'))
    const cursor = document.createElement('div')
    cursor.id = 'demo-cursor'
    const pos = sessionStorage.getItem('demo-cursor')?.split(',') ?? ['-50', '-50']
    cursor.style.translate = `${pos[0]}px ${pos[1]}px`
    document.body.append(band, cursor)
    addEventListener('mousemove', (e) => {
      cursor.style.translate = `${e.clientX}px ${e.clientY}px`
      sessionStorage.setItem('demo-cursor', `${e.clientX},${e.clientY}`)
    }, true)
    addEventListener('mousedown', () => cursor.classList.add('down'), true)
    addEventListener('mouseup', () => cursor.classList.remove('down'), true)
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install)
  else install()
}

/** 録画する窓を作る。終わったら finish で動画を名前をつけて置く */
export async function startRecording(browser: Browser, size = DESKTOP): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({
    viewport: size,
    recordVideo: { dir: `${RAW_DIR}/tmp`, size },
    locale: 'ja-JP',
    timezoneId: 'Asia/Tokyo',
  })
  await context.addInitScript(overlay)
  const page = await context.newPage()
  return { context, page }
}

/** 録画を止め、`<名前>.webm` として置く */
export async function finish(context: BrowserContext, page: Page, name: string): Promise<void> {
  await caption(page, '')
  await pause(page, 300)
  const video = page.video()
  await context.close()
  if (!video) throw new Error('録画がありません')
  await video.saveAs(`${RAW_DIR}/${name}.webm`)
  await video.delete()
}

export const pause = (page: Page, ms: number) => page.waitForTimeout(ms)

/**
 * 字幕を出し、読めるだけ待つ（文字の数に合わせて、1.6〜4秒）。
 * 字幕はふだん、下に出るお知らせと重ならない高さに出す。low：画面のいちばん下に出す（ボタンをふさがないように）
 */
export async function caption(page: Page, text: string, { ms, low = false }: { ms?: number; low?: boolean } = {}): Promise<void> {
  await page.evaluate(
    ({ t, atBottom }) => {
      sessionStorage.setItem('demo-caption', t)
      sessionStorage.setItem('demo-caption-low', atBottom ? '1' : '')
      const el = document.getElementById('demo-caption')
      if (!el) return
      el.textContent = t
      el.classList.toggle('low', atBottom)
    },
    { t: text, atBottom: low },
  )
  if (text) await pause(page, ms ?? Math.min(4000, Math.max(1600, text.length * 110)))
}

/** マウスをゆっくり動かしてから押す */
export async function click(page: Page, target: Locator): Promise<void> {
  await target.scrollIntoViewIfNeeded()
  const box = await target.boundingBox()
  if (!box) throw new Error('押す場所が見えません')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 18 })
  await pause(page, 200)
  await target.click()
  await pause(page, 350)
}

/** マウスを合わせるだけ（吹き出しを見せる） */
export async function hover(page: Page, target: Locator): Promise<void> {
  const box = await target.boundingBox()
  if (!box) throw new Error('合わせる場所が見えません')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 18 })
}

/** 入力欄を押して、1文字ずつ打つ（長い文は速く打つ） */
export async function type(page: Page, field: Locator, text: string): Promise<void> {
  await click(page, field)
  await field.pressSequentially(text, { delay: text.length > 30 ? 25 : 70 })
  await pause(page, 250)
}

/** ログイン画面から、見本のユーザーでログインする */
export async function loginAs(page: Page, username: string): Promise<void> {
  await page.goto('/login')
  await type(page, page.getByLabel('メールアドレス'), demoEmail(username))
  await type(page, page.getByLabel('パスワード'), DEMO_PASSWORD)
  await click(page, page.getByRole('button', { name: 'ログイン' }))
  await expect(page.getByRole('heading', { level: 1, name: 'タイムライン' })).toBeVisible()
}

/** 一覧のレビューを、書籍名で探す（いちばん上のもの） */
export const reviewItem = (page: Page, bookTitle: string) =>
  page
    .locator('article.review')
    .filter({ has: page.getByRole('link', { name: `『${bookTitle}』`, exact: true }) })
    .first()

/** 投稿に使う、表紙ふうの写真（JPEG）をブラウザの canvas で作る（写真のファイルをリポジトリに置かない） */
export async function coverPhoto(browser: Browser, title: string, color: string) {
  const page = await browser.newPage()
  const dataUrl = await page.evaluate(
    ({ text, base }) => {
      const canvas = document.createElement('canvas')
      canvas.width = 600
      canvas.height = 800
      const g = canvas.getContext('2d')!
      const grad = g.createLinearGradient(0, 0, 600, 800)
      grad.addColorStop(0, base)
      grad.addColorStop(1, '#0b1230')
      g.fillStyle = grad
      g.fillRect(0, 0, 600, 800)
      g.fillStyle = 'rgba(255, 255, 255, 0.9)'
      for (let i = 0; i < 70; i++) g.fillRect((i * 97) % 600, (i * 151) % 520, 3, 3)
      g.strokeStyle = 'rgba(255, 230, 150, 0.9)'
      g.lineWidth = 6
      g.beginPath()
      g.moveTo(40, 640)
      g.bezierCurveTo(200, 520, 380, 700, 560, 560)
      g.stroke()
      g.fillStyle = '#fff'
      g.font = 'bold 64px "Yu Mincho", "MS Mincho", serif'
      g.textAlign = 'center'
      g.fillText(text, 300, 380)
      return canvas.toDataURL('image/jpeg', 0.9)
    },
    { text: title, base: color },
  )
  await page.close()
  return { name: 'cover.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(dataUrl.split(',')[1]!, 'base64') }
}
