import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  timeout: 180_000,
  use: { baseURL: 'http://localhost:5174', browserName: 'chromium', channel: 'chrome', headless: true, trace: 'retain-on-failure' },
  webServer: { command: 'npm run dev -- --host 127.0.0.1 --port 5174 --strictPort --bypass-lock', url: 'http://localhost:5174', reuseExistingServer: false, env: { VITE_API_PROXY_TARGET: 'http://localhost:8001' }, timeout: 60_000 },
  reporter: 'list',
})
