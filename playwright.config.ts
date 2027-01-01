import { defineConfig, devices } from '@playwright/test';

const PORT = 8788;
// Set BASE_URL to run the same checks against the live site.
const baseURL = process.env.BASE_URL ?? `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL, trace: 'retain-on-failure' },
  projects: [
    { name: 'computer', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 820 } } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  // The same file server Cloudflare runs, so a missing file is a 404 here too.
  webServer: process.env.BASE_URL
    ? undefined
    : {
        command: `npx wrangler dev --port ${PORT}`,
        url: baseURL,
        reuseExistingServer: !process.env.CI,
      },
});
