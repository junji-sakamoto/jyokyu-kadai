// README の動画（#130）：録画した webm を、MP4 と GIF にして docs/videos に置く。
// npm run demo:video の後半で流れる（先に playwright.config.demo.ts で録画する）。
// ffmpeg が要る（例：winget install Gyan.FFmpeg）。
//
// - MP4：H.264。GitHub やブラウザでそのまま再生でき、先頭から読み込める形（faststart）
// - GIF：README でその場で動く。10コマ/秒、横 800px（スマートフォンの幅の動画は 6コマ/秒、横 320px、128色）。
//   色はその動画から作ったパレットを使い、文字がにじまないようにする
import { execFileSync } from 'node:child_process'
import { mkdirSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const rawDir = resolve(here, '../test-results/demo-video')
const outDir = resolve(here, '../../docs/videos')
mkdirSync(outDir, { recursive: true })

const ffmpeg = (args) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' })
const mb = (file) => (statSync(file).size / 1024 / 1024).toFixed(1)

const files = readdirSync(rawDir).filter((f) => f.endsWith('.webm'))
if (files.length === 0) throw new Error(`録画がありません：${rawDir}`)

for (const file of files.sort()) {
  const name = file.replace(/\.webm$/, '')
  const input = join(rawDir, file)
  const mp4 = join(outDir, `${name}.mp4`)
  const gif = join(outDir, `${name}.gif`)
  // スマートフォンの幅の動画はスクロールで画面全体が変わり重くなるので、コマ数・幅・色の数を下げ、ディザを付けない
  const mobile = name.includes('mobile')
  const width = mobile ? 320 : 800
  const fps = mobile ? 6 : 10
  const palette = mobile ? 'palettegen=stats_mode=diff:max_colors=128' : 'palettegen=stats_mode=diff'
  const dither = mobile ? 'none' : 'bayer:bayer_scale=5'

  ffmpeg(['-i', input, '-c:v', 'libx264', '-preset', 'slow', '-crf', '24', '-pix_fmt', 'yuv420p', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-movflags', '+faststart', '-an', mp4])
  ffmpeg([
    '-i', input,
    '-filter_complex',
    `fps=${fps},scale=${width}:-1:flags=lanczos,split[a][b];[a]${palette}[p];[b][p]paletteuse=dither=${dither}:diff_mode=rectangle`,
    gif,
  ])
  console.log(`${name}：MP4 ${mb(mp4)}MB、GIF ${mb(gif)}MB`)
}
console.log(`置いた場所：${outDir}`)
