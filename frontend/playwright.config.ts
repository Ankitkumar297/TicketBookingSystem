import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  timeout: 180_000,
  use: { baseURL: 'http://localhost:5173', browserName: 'chromium', channel: 'chrome', headless: true, trace: 'retain-on-failure' },
  reporter: 'list',
})
