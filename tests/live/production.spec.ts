import { expect, test } from '@playwright/test'
import en from '../../src/i18n/en.json' with { type: 'json' }

test('production serves the privacy headers and the English demo reaches the red alert', async ({ page }) => {
  const response = await page.goto('/')
  expect(response?.ok()).toBe(true)
  const headers = await response?.allHeaders()
  expect(headers?.['cross-origin-opener-policy']).toBe('same-origin')
  expect(headers?.['cross-origin-embedder-policy']).toBe('credentialless')
  expect(await page.evaluate(() => crossOriginIsolated)).toBe(true)
  expect(headers?.['permissions-policy']).toContain('microphone=(self)')
  expect(headers?.['content-security-policy']).toContain("default-src 'self'")
  await expect(page).toHaveTitle('CallGuard')
  await expect(page.getByRole('heading', { name: en.ui.landing.headline })).toBeVisible()
  await page.getByRole('combobox', { name: en.ui.language }).selectOption('en')
  await page.getByRole('button', { name: en.ui.sample }).click()
  const phone = page.getByRole('region', { name: en.ui.demo })
  await expect(phone.getByText(en.ui.practice.onSpeaker)).toBeVisible()
  await phone.getByRole('button', { name: en.ui.guard }).click()
  await expect(page.getByText(en.ui.demoMicOff, { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: en.ui.hangUp })).toBeVisible()
  await expect(page.getByText(en.ruleExplanations['digital-arrest'])).toBeVisible()
  await expect(phone.getByRole('button', { name: en.ui.helpline })).toBeDisabled()
})

test('the isolated production page can fetch Whisper weights from the model host', async ({ page }) => {
  await page.goto('/')
  const response = await page.evaluate(async () => {
    const url = 'https://huggingface.co/onnx-community/whisper-base/resolve/main/onnx/encoder_model_quantized.onnx'
    const model = await fetch(url, { credentials: 'omit', headers: { Range: 'bytes=0-0' } })
    await model.body?.cancel()
    return { ok: model.ok, type: model.type }
  })
  expect(response).toEqual({ ok: true, type: 'cors' })
})
