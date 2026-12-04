import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import en from '../../src/i18n/en.json' with { type: 'json' }
import hi from '../../src/i18n/hi.json' with { type: 'json' }
import ownerMessages from '../fixtures/stage7-messages.json' with { type: 'json' }
import { predictScamProbability } from '../../src/detect/model'
import { scoreTranscript } from '../../src/detect/score'
import { expectReadableText } from './visible-type'

for (const [language, { ui }] of Object.entries({ en, hi })) {
  test(`the ${language} landing explains the app and shows usable examples`, async ({ page }, info) => {
    const mobile = info.project.name === 'mobile-chromium'
    await page.setViewportSize(mobile ? { width: 412, height: 915 } : { width: 1280, height: 720 })
    await page.goto('/')
    await page.getByRole('combobox', { name: en.ui.language }).selectOption(language)
    await expect(page.locator('html')).toHaveAttribute('lang', language)
    await expect(page.getByRole('heading', { name: ui.landing.headline })).toBeInViewport()
    await expect(page.getByRole('button', { name: ui.practice.realCall })).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole('button', { name: ui.sample })).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole('combobox', { name: ui.language })).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole('banner').getByRole('combobox', { name: ui.language })).toHaveCount(1)
    const banner = page.getByRole('banner')
    if (mobile) {
      await expect(banner.getByRole('button', { name: ui.menu })).toBeInViewport({ ratio: 1 })
      expect((await banner.boundingBox())!.height).toBeLessThan(82)
    } else {
      await expect(banner.getByRole('link', { name: ui.guide.title })).toBeInViewport({ ratio: 1 })
      await expect(banner.getByRole('button', { name: ui.landing.read })).toBeVisible()
      await expect(banner.getByRole('button', { name: ui.settings })).toBeVisible()
    }
    await expect(page.locator('.hero-demo .handset')).toBeInViewport()
    if (mobile) {
      expect((await page.locator('.hero-demo .handset').boundingBox())!.width).toBeGreaterThanOrEqual(page.viewportSize()!.width * .7)
    }
    for (const name of [ui.tryIt.title, ui.clip.title, ui.landing.works, ui.landing.tricks, ui.landing.privacyTitle,
      ui.landing.languages, ui.landing.danger, ui.more.faq, ui.more.facts, ui.guide.title]) {
      await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
    }
    await expect(page.locator('.story-steps li')).toHaveCount(4)

    const game = page.getByRole('region', { name: ui.landing.tricks })
    const answers = [true, false, true, true, true, true, false, true, true, true, true, true]
    const examples = ui.landing.tactics.map(([, words]) => words)
    examples.splice(5, 0, ui.tryIt.chips[4]![1]!)
    examples.splice(1, 0, ui.tryIt.chips[3]![1]!)
    for (const [index, scam] of answers.entries()) {
      const progress = ui.game.progress.replace('{step}', String(index + 1)).replace('{total}', '12')
      await expect(game.getByText(progress, { exact: true })).toBeVisible()
      await expect(game.locator('blockquote')).toContainText(examples[index]!)
      await game.getByRole('button', { name: scam ? ui.game.scam : ui.safe, exact: true }).click()
      await expect(game.getByRole('status')).toContainText(ui.game.correct)
      await game.getByRole('button', { name: ui.guide.next }).click()
    }
    await expect(game.getByRole('status')).toHaveText(ui.landing.real)
    await expect(game.getByText(ui.game.score.replace('{score}', '12').replace('{total}', '12'))).toBeVisible()

    const checker = page.getByRole('region', { name: ui.tryIt.title })
    for (const [index, [title, words]] of ui.tryIt.chips.entries()) {
      await checker.getByRole('button', { name: title, exact: true }).click()
      await expect(page.getByRole('textbox', { name: ui.tryIt.prompt })).toHaveValue(words!)
      const verdict = index === 3 || index === 4 ? ui.noWarningSigns : ui['scam-likely']
      await expect(checker.getByRole('heading', { name: verdict, exact: true })).toBeVisible()
    }
    await page.getByRole('button', { name: ui.tryIt.chips[0]![0] }).click()
    const trigger = page.locator('.highlighted-words mark a').first()
    await expect(trigger).toBeVisible()
    await trigger.click()
    await expect(page.locator('.reasons li:focus')).toBeVisible()
    await page.getByText(ui.more.entries[0]![0]!, { exact: true }).click()
    await expect(page.getByText(ui.more.entries[0]![1]!, { exact: true })).toBeVisible()
    await expectReadableText(page.locator('.landing'))
  })
}

test('Try it scores the owner’s messages with the live classifier and reasons', async ({ page }) => {
  await page.goto('/')
  const { ui } = en
  const checker = page.getByRole('region', { name: ui.tryIt.title })
  const input = checker.getByRole('textbox', { name: ui.tryIt.prompt })
  for (const { text, reasons } of ownerMessages) {
    await input.fill(text)
    await expect(checker.getByRole('heading', { name: ui['scam-likely'] })).toBeVisible()
    for (const reason of reasons) {
      await expect(checker.getByText(en.ruleExplanations[reason as keyof typeof en.ruleExplanations])).toBeVisible()
    }
  }
  const genuine = 'India Post will deliver your parcel tomorrow. No action needed.'
  await input.fill(genuine)
  await expect(checker.getByRole('heading', { name: ui.noWarningSigns })).toBeVisible()
  await expect(checker.getByText(ui.safeHint)).toBeVisible()
  await expect(checker.getByRole('heading', { name: ui.heard })).toHaveCount(0)
  const { score } = scoreTranscript(genuine, predictScamProbability(genuine))
  expect(score).toBeGreaterThan(0)
  await expect(checker.locator('.try-score')).toContainText(`${score}/100`)
})

test('Try it grows for pasted text and brings the mobile verdict into view', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile-chromium', 'Checks the mobile editor and scrolling')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const message = ownerMessages[0]!.text + '\n\n' + ownerMessages[1]!.text.repeat(3)
  await page.addInitScript(value => {
    let calls = 0
    Object.defineProperty(navigator.clipboard, 'readText', {
      value: () => calls++ === 0 ? Promise.resolve(value) : Promise.reject(new Error('Clipboard permission denied')),
    })
  }, message)
  await page.goto('/')
  const checker = page.getByRole('region', { name: en.ui.tryIt.title })
  const input = checker.getByRole('textbox', { name: en.ui.tryIt.prompt })
  const initial = (await input.boundingBox())!.height
  await checker.getByRole('button', { name: en.ui.tryIt.paste }).click()
  await expect(input).toHaveValue(message)
  await expect(checker.getByRole('heading', { name: en.ui['scam-likely'] })).toBeInViewport({ ratio: 1 })
  expect((await input.boundingBox())!.height).toBeGreaterThan(initial)
  expect(await input.evaluate(node => node.scrollHeight - node.clientHeight)).toBeLessThanOrEqual(1)
  expect((await checker.locator('.gauge').boundingBox())!.width).toBeLessThanOrEqual(220)
  await checker.getByRole('button', { name: en.ui.tryIt.paste }).click()
  await expect(checker.getByText(en.ui.tryIt.pasteHint)).toBeVisible()
  await expect(input).toBeFocused()
  await checker.getByRole('button', { name: en.ui.tryIt.clear }).click()
  await expect(input).toHaveValue('')
  await checker.getByRole('button', { name: 'Parcel link', exact: true }).click()
  await expect(checker.getByRole('heading', { name: en.ui['scam-likely'] })).toBeInViewport({ ratio: 1 })
})

test('the mobile menu traps focus, closes with Escape and passes axe', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile-chromium', 'Mobile menu')
  await page.goto('/')
  const { ui } = en
  const trigger = page.getByRole('button', { name: ui.menu })
  await trigger.click()
  const menu = page.getByRole('dialog', { name: ui.menu })
  const guide = menu.getByRole('link', { name: ui.guide.title })
  const close = menu.getByRole('button', { name: ui.close })
  await expect(guide).toBeFocused()
  await expect(menu.getByRole('button', { name: ui.landing.read })).toBeVisible()
  await page.keyboard.press('Shift+Tab')
  await expect(close).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(guide).toBeFocused()
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(result.violations).toEqual([])
  await page.keyboard.press('Escape')
  await expect(menu).toBeHidden()
  await expect(trigger).toBeFocused()
  await trigger.click()
  await menu.getByRole('button', { name: ui.settings }).click()
  await expect(menu).toBeHidden()
  await expect(page.getByRole('dialog', { name: ui.settings })).toBeVisible()
})

test('the handset tilts under the pointer, resets off-screen and unmounts when guarding', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile-chromium', 'Pointer tilt uses a fine pointer')
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'hardwareConcurrency', { value: 8 })
    Object.defineProperty(navigator, 'deviceMemory', { value: 8 })
    Object.defineProperty(navigator, 'connection', { value: { saveData: false, addEventListener() {}, removeEventListener() {} } })
  })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/?speech=mock')
  const stage = page.locator('.phone-stage')
  const object = page.locator('.phone-object')
  await expect(stage).toBeVisible()
  await expect(stage.locator('canvas')).toBeVisible()
  await expect(stage).toHaveAttribute('data-awake', 'true')
  await expect(object).toHaveAttribute('data-ringing', 'true')
  await expect(object.locator('.handset')).toHaveCSS('animation-name', 'ringing-buzz')
  await expect(object.getByRole('button', { name: en.ui.practice.decline })).toBeVisible()
  await expect.poll(async () => {
    await stage.hover({ position: { x: 60, y: 60 } })
    const tilt = await object.evaluate(node => (node as HTMLElement).style.getPropertyValue('--tilt-x'))
    return Math.abs(Number.parseFloat(tilt))
  }).toBeGreaterThan(1)
  await page.getByRole('heading', { name: en.ui.more.facts }).scrollIntoViewIfNeeded()
  await expect(stage.locator('canvas')).toHaveCount(0)
  await expect.poll(() => object.evaluate(node => (node as HTMLElement).style.getPropertyValue('--tilt-x'))).toBe('0deg')
  await page.getByRole('button', { name: en.ui.practice.realCall }).click()
  await page.getByRole('dialog', { name: en.ui.practice.realCall }).getByRole('button', { name: en.ui.guard }).click()
  await expect(object).toHaveCount(0)
  await expect(page.getByRole('heading', { name: en.ui.hangUp })).toBeVisible()
})

test('the story fits four desktop columns, two tablet columns and one mobile column', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile-chromium', 'Exercises each breakpoint in one browser')
  await page.goto('/')
  const story = page.getByRole('region', { name: en.ui.landing.works })
  const list = story.getByRole('list')
  await expect(list.getByRole('listitem')).toHaveCount(4)
  await expect(list.locator('.handset')).toHaveCount(4)
  for (const [width, columns] of [[1440, 4], [820, 2], [412, 1]] as const) {
    await page.setViewportSize({ width, height: 900 })
    await expect.poll(() => list.evaluate(node => getComputedStyle(node).gridTemplateColumns.split(' ').length)).toBe(columns)
    if (columns === 4) expect((await story.boundingBox())!.height).toBeLessThan(900)
  }
})

test('reduced motion leaves the hero and story illustrations static', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: en.ui.landing.headline })).toBeVisible()
  await expect(page.locator('.phone-object')).toHaveCSS('transform', 'none')
  await expect(page.locator('.hero-field canvas')).toHaveCount(0)
  await expect(page.locator('.story-steps .handset')).toHaveCount(4)
})

test('the Hindi mobile story shows all four steps in reading order', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile-chromium', 'Uses the touch viewport')
  await page.goto('/')
  await page.getByRole('combobox', { name: en.ui.language }).selectOption('hi')
  const { ui } = hi
  const story = page.getByRole('region', { name: ui.landing.works })
  await expect(story.getByRole('heading', { level: 3 })).toHaveText(ui.landing.steps)
  await expect(story.locator('.handset')).toHaveCount(4)
  await expectReadableText(story, 20)
})

test('the demo has a Hindi walkthrough and fetches video only on playback', async ({ page }) => {
  const mediaRequests: string[] = []
  page.on('request', request => {
    if (/\/media\/callguard-demo\.(webm|mp4)$/.test(request.url())) mediaRequests.push(request.url())
  })
  await page.goto('/')
  await page.getByRole('combobox', { name: en.ui.language }).selectOption('hi')
  const demo = page.getByRole('region', { name: hi.ui.demoVideo.title })
  const video = demo.locator('video')
  await expect(video).toHaveAttribute('preload', 'none')
  await expect(video).toHaveJSProperty('controls', true)
  await expect(video).toHaveAccessibleDescription(hi.ui.demoVideo.description)
  await expect(demo.getByRole('listitem')).toHaveText(hi.ui.demoVideo.highlights)
  const frame = (await demo.locator('.demo-video-frame').boundingBox())!
  if (page.viewportSize()!.width > 1000) {
    expect(frame.height).toBeGreaterThanOrEqual(560)
    expect(frame.height).toBeLessThanOrEqual(640)
  } else {
    const copy = (await demo.locator('.demo-video-copy').boundingBox())!
    expect(frame.width).toBeCloseTo(copy.width, 0)
  }
  await expect(video).toHaveAttribute('poster', '/media/callguard-demo-poster.webp')
  await demo.getByText(hi.ui.demoVideo.transcript, { exact: true }).click()
  await expect(demo.getByText(hi.ui.demoVideo.steps[0]!)).toBeVisible()
  expect(mediaRequests).toEqual([])

  await video.evaluate((element: HTMLVideoElement) => element.play())
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.currentTime)).toBeGreaterThan(0)
  await video.evaluate((element: HTMLVideoElement) => element.pause())
  expect(mediaRequests.length).toBeGreaterThan(0)
})

for (const target of ['landing', 'voice clip', 'red alert']) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`${target} in ${scheme} meets automated WCAG checks`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme })
      await page.goto(target === 'red alert' ? '/?speech=mock' : target === 'voice clip' ? '/#/check-clip' : '/')
      if (target === 'red alert') {
        await page.getByRole('button', { name: en.ui.practice.realCall }).click()
        await page.getByRole('dialog', { name: en.ui.practice.realCall }).getByRole('button', { name: en.ui.guard }).click()
        await expect(page.getByRole('heading', { name: en.ui.hangUp })).toBeVisible()
      } else if (target === 'landing') {
        const selected = page.getByRole('button', { name: en.ui.tryIt.chips[0]![0] })
        await selected.click()
        await selected.hover()
      } else {
        await expect(page.getByRole('heading', { name: en.ui.clip.title })).toBeVisible()
        await expect(page.locator('.clip-sample')).toHaveCount(4)
      }
      if (target !== 'red alert') {
        await expect(page.locator('.app-shell')).toHaveCSS('background-color', 'rgb(255, 253, 247)')
      }
      const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']
      if (target === 'red alert') tags.push('wcag2aaa')
      const result = await new AxeBuilder({ page }).withTags(tags).analyze()
      expect(result.violations).toEqual([])
    })
  }
}
