import { expect, test } from '@playwright/test'
import en from '../../src/i18n/en.json' with { type: 'json' }

test('Android users can reach the native release and check a message after the call', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile-chromium', 'Android user agent')
  await page.goto('/')
  const copy = en.ui.androidWeb
  const options = page.getByRole('region', { name: copy.title })
  await expect(options.getByText(copy.limit)).toBeVisible()
  await expect(options.getByText(copy.secondDevice)).toBeVisible()
  await expect(options.getByRole('link', { name: copy.getApp })).toHaveAttribute('href', /github\.com\/[^/]+\/callguard\/releases/)
  await options.getByRole('link', { name: copy.afterCall }).click()
  await expect(page.getByRole('heading', { name: en.ui.tryIt.title })).toBeFocused()
  await page.getByRole('textbox', { name: en.ui.tryIt.prompt }).fill('Please tell me your OTP.')
  await expect(page.getByRole('region', { name: en.ui.tryIt.title }).getByRole('heading', { name: en.ui['scam-likely'] })).toBeVisible()
})

test('the real-call dialog returns focus to Try it when its route is already active', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile-chromium', 'Android user agent')
  await page.goto('/#/try-it')
  const checker = page.getByRole('heading', { name: en.ui.tryIt.title })
  await expect(checker).toBeFocused()
  await page.getByRole('button', { name: en.ui.practice.realCall, exact: true }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('link', { name: en.ui.androidWeb.afterCall }).click()
  await expect(dialog).toBeHidden()
  await expect(page).toHaveURL(/#\/try-it$/)
  await expect(checker).toBeFocused()
  await expect(checker).toBeInViewport()
})
