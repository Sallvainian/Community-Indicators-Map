import { defineConfig, devices } from '@playwright/test';

// Not the port npm run dev uses, so the two never mix.
const PORT = 8789;
// Set BASE_URL to run the checks against the live site, all but account.spec.ts.
const baseURL = process.env.BASE_URL ?? `http://127.0.0.1:${PORT}`;

const test = '-c wrangler.test.jsonc --persist-to .wrangler/test';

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
  // wrangler.test.jsonc answers for Google, GitHub and Apple, so no key is needed.
  webServer: process.env.BASE_URL
    ? undefined
    : {
        command: `npx wrangler d1 migrations apply DB --local ${test} && npx wrangler dev --port ${PORT} ${test}`,
        url: baseURL,
        reuseExistingServer: !process.env.CI,
      },
});
