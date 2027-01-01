import { expect } from '@playwright/test';
// Fails a test when any file the page asks for answers with an error.
import { test } from '@seontechnologies/playwright-utils/network-error-monitor/fixtures';

test('the information panel leads to the privacy policy', async ({ page }) => {
  await page.goto('/');
  await page.locator('#babout').click();
  await page.getByRole('link', { name: 'Privacy Policy', exact: true }).click();
  await expect(page).toHaveURL('/privacy');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Privacy Policy');
});

// The policy says so itself, so it has to stay true.
test('the privacy policy loads nothing from other companies and sets no cookies', async ({ page, baseURL }) => {
  const others: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).origin !== new URL(baseURL!).origin) others.push(request.url());
  });
  await page.goto('/privacy', { waitUntil: 'networkidle' });
  expect(others).toEqual([]);
  expect(await page.context().cookies()).toEqual([]);
  // Nothing sticks out sideways, which on a phone would hide part of the text.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
