import { defineConfig, devices } from '@playwright/test'

const baseURL = 'http://127.0.0.1:4174'
const outDir = '.npm-cache/playwright-dist'

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/*.spec.ts',
  use: { baseURL },
  retries: process.env.CI ? 2 : 0,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile-chromium', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: `npm run build -- --mode test --outDir ${outDir} && npm run preview -- --outDir ${outDir} --host 127.0.0.1 --port 4174 --strictPort`,
    url: baseURL,
    reuseExistingServer: false,
  },
})
