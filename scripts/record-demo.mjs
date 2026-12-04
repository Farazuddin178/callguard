import { copyFile, mkdir, mkdtemp, rm, stat, writeFile } from 'node:fs/promises'
import { setTimeout as wait } from 'node:timers/promises'
import { chromium, devices, expect } from '@playwright/test'
import gifenc from 'gifenc'
import pngjs from 'pngjs'
import sharp from 'sharp'
import { preview } from 'vite'
import en from '../src/i18n/en.json' with { type: 'json' }
import hi from '../src/i18n/hi.json' with { type: 'json' }

const messages = [
  'Your parcel is on hold. Pay a delivery fee now to release it: https://parcel.example/pay',
  'Bank notice: Your monthly statement is ready in the app. No action is required.',
]
const { viewport, userAgent, isMobile, hasTouch } = devices['Pixel 7']
const width = 480
const height = Math.round(width * viewport.height / viewport.width)
const videoFile = 'docs/evidence/video/callguard-demo.webm'
const gifFile = 'docs/evidence/img/callguard-demo.gif'
const publicMedia = 'public/media'
const { GIFEncoder, quantize, applyPalette } = gifenc
const { PNG } = pngjs

async function playDemo(page, capture) {
  await page.addInitScript(samples => {
    let next = 0
    Object.defineProperty(globalThis.navigator.clipboard, 'readText', { value: async () => samples[next++] })
  }, messages)

  await page.goto('/?speech=mock')
  await page.getByRole('combobox', { name: en.ui.language }).selectOption('hi')
  await page.evaluate(() => globalThis.document.fonts.ready.then(() => {}))
  await capture(6)

  await page.getByRole('button', { name: hi.ui.practice.realCall }).click()
  const guard = page.getByRole('dialog', { name: hi.ui.practice.realCall }).getByRole('button', { name: hi.ui.guard })
  await expect(guard).toBeVisible()
  await capture(5)
  await guard.click()
  await expect(page.getByRole('heading', { name: hi.ui.listening })).toBeVisible()
  await capture()
  const words = page.locator('section[aria-live="polite"]')
  await expect(words).toContainText('क्या मेरी आवाज़', { timeout: 12_000 })
  await capture()
  await expect(words).toContainText('मैं पुलिस से बोल रहा हूँ', { timeout: 12_000 })
  await capture()

  await expect(page.getByRole('heading', { name: hi.ui.hangUp })).toBeVisible({ timeout: 12_000 })
  await expect(page.getByText(hi.ui.alertHelp)).toBeVisible()
  await expect(page.getByRole('link', { name: hi.ui.helpline })).toHaveAttribute('href', 'tel:1930')
  await capture(8)
  const callReason = page.getByText(hi.ruleExplanations['digital-arrest'], { exact: true })
  await callReason.scrollIntoViewIfNeeded()
  await capture(7)
  await page.getByRole('button', { name: hi.ui.hungUp }).click()

  await page.getByRole('combobox', { name: hi.ui.language }).selectOption('en')
  await page.evaluate(() => { globalThis.location.hash = '/try-it' })
  const checker = page.getByRole('region', { name: en.ui.tryIt.title })
  const input = checker.getByRole('textbox', { name: en.ui.tryIt.prompt })
  const paste = checker.getByRole('button', { name: en.ui.tryIt.paste })
  const showEditor = () => paste.evaluate(button => button.scrollIntoView({ block: 'start', behavior: 'instant' }))
  await showEditor()
  await capture(6)
  await paste.click()
  await expect(input).toHaveValue(messages[0])
  const red = checker.getByRole('heading', { name: en.ui['scam-likely'] })
  await expect(red).toBeVisible()
  await showEditor()
  await capture(5)
  await red.evaluate(heading => heading.scrollIntoView({ block: 'start', behavior: 'instant' }))
  await expect(checker.getByRole('list').first().getByRole('listitem').first()).toBeVisible()
  await capture(8)
  await paste.click()
  await expect(input).toHaveValue(messages[1])
  await showEditor()
  await capture(5)
  const safe = checker.getByRole('heading', { name: en.ui.noWarningSigns })
  await safe.evaluate(heading => heading.scrollIntoView({ block: 'start', behavior: 'instant' }))
  await capture(9)
  await expect(safe).toBeVisible()
  await expect(red).toHaveCount(0)
}

async function saveMp4(browser, baseURL) {
  const page = await browser.newPage({ baseURL, acceptDownloads: true })
  try {
    await page.route('**/transcode', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }))
    await page.route('**/transcode-source.webm', route => route.fulfill({ contentType: 'video/webm', path: videoFile }))
    await page.goto('/transcode')
    const download = page.waitForEvent('download', { timeout: 110_000 })
    await page.evaluate(async () => {
      const document = globalThis.document
      const video = document.createElement('video')
      video.src = '/transcode-source.webm'
      video.muted = true
      await video.play()
      video.pause()
      const canvas = document.createElement('canvas')
      canvas.width = video.videoWidth
      canvas.height = video.videoHeight
      const context = canvas.getContext('2d')
      const draw = () => context.drawImage(video, 0, 0)
      draw()
      const chunks = []
      const frameRate = 24
      const recorder = new globalThis.MediaRecorder(canvas.captureStream(frameRate), {
        mimeType: 'video/mp4;codecs=avc1.42001f',
        videoBitsPerSecond: 900_000,
      })
      recorder.ondataavailable = event => chunks.push(event.data)
      recorder.onstop = () => {
        const link = document.createElement('a')
        link.href = globalThis.URL.createObjectURL(new globalThis.Blob(chunks, { type: 'video/mp4' }))
        link.download = 'callguard-demo.mp4'
        link.click()
      }
      const frames = globalThis.setInterval(draw, 1000 / frameRate)
      video.onended = () => {
        globalThis.clearInterval(frames)
        recorder.stop()
      }
      recorder.start()
      await video.play()
    })
    await (await download).saveAs(`${publicMedia}/callguard-demo.mp4`)
  } finally {
    await page.close()
  }
}

const server = await preview({ mode: 'demo', build: { outDir: '.npm-cache/demo-dist' }, preview: { host: '127.0.0.1', port: 0 } })
let recordingDir
try {
  recordingDir = await mkdtemp('.npm-cache/demo-recording-')
  const baseURL = server.resolvedUrls.local[0]
  const browser = await chromium.launch()
  try {
    const context = await browser.newContext({
      viewport, userAgent, isMobile, hasTouch,
      baseURL,
      deviceScaleFactor: width / viewport.width,
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
      recordVideo: { dir: recordingDir, size: { width, height } },
    })
    await context.route('**/*', route => route.request().url().startsWith(baseURL) ? route.continue() : route.abort())
    const page = await context.newPage()
    page.setDefaultTimeout(10_000)
    const gif = GIFEncoder()
    const start = performance.now()
    let frame, poster
    function writeFrame(until) {
      if (!frame) return
      const { data, width, height } = PNG.sync.read(frame.png)
      const palette = quantize(data, 96)
      gif.writeFrame(applyPalette(data, palette), width, height, { palette, delay: until - frame.at, repeat: 0 })
    }

    await playDemo(page, async (seconds = 0) => {
      const png = await page.screenshot()
      poster ??= png
      const at = performance.now()
      writeFrame(at)
      frame = { png, at }
      await wait(seconds * 1_000)
    })
    const end = performance.now()
    writeFrame(end)
    gif.finish()
    const duration = (end - start) / 1_000
    const video = page.video()
    await context.close()
    const webm = await video.path()
    const videoBytes = (await stat(webm)).size
    const gifBytes = gif.bytesView()
    if (duration < 60 || duration > 90 || videoBytes >= 15_000_000 || gifBytes.length >= 6_000_000) {
      throw new Error(`Demo limits exceeded (${duration.toFixed(1)} s, ${videoBytes} video bytes, ${gifBytes.length} GIF bytes)`)
    }
    await mkdir('docs/evidence/video', { recursive: true })
    await video.saveAs(videoFile)
    await writeFile(gifFile, gifBytes)
    await mkdir(publicMedia, { recursive: true })
    await copyFile(videoFile, `${publicMedia}/callguard-demo.webm`)
    await sharp(poster).resize(360).webp({ quality: 84 }).toFile(`${publicMedia}/callguard-demo-poster.webp`)
    console.log(`Captured ${duration.toFixed(1)} s, WebM ${videoBytes} bytes, GIF ${gifBytes.length} bytes at ${width} px wide.`)
    await saveMp4(browser, baseURL)
  } finally {
    await browser.close()
  }
} finally {
  await server.close()
  if (recordingDir) await rm(recordingDir, { recursive: true, force: true })
}
