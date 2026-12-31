import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests',
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4173',
    // the Edge already installed on Windows, so no browser download; set PW_CHANNEL=chrome to use Chrome
    channel: process.env.PW_CHANNEL ?? 'msedge',
    viewport: { width: 1366, height: 900 },
  },
  webServer: {
    command: 'npm run build && npm run preview -- --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: false,
  },
});
