import { expect, type Page } from '@playwright/test';
// Fails a test when any file the page asks for answers with an error.
import { test } from '@seontechnologies/playwright-utils/network-error-monitor/fixtures';

/** The list is open on a computer and closed on a phone. */
async function openList(page: Page) {
  const button = page.locator('#blayers');
  if ((await button.getAttribute('aria-expanded')) !== 'true') await button.click();
}

const row = (page: Page, name: string) =>
  page.locator('#info tr').filter({ has: page.getByRole('button', { name, exact: true }) });

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#legend b')).toHaveText('Violent crime');
  await expect(page.locator('#load')).toBeHidden();
});

test('opens on the Twin Cities with the map drawn', async ({ page }) => {
  await expect(page).toHaveTitle('Community Indicators Map');
  const colors = () =>
    page.locator('#map').evaluate((canvas: HTMLCanvasElement) => {
      const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
      const seen = new Set<number>();
      for (let i = 0; i < data.length; i += 4) seen.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
      // Darkest and palest shade of the scale: both are on screen only when
      // the Minneapolis neighborhoods and the towns around them are drawn.
      return [seen.has(0x64307d), seen.has(0xfffbd9)];
    });
  await expect.poll(colors).toEqual([true, true]);
});

// These numbers change when the data is refreshed. Check the new ones against
// the source before changing them here.
test('a school button shows that neighborhood and its numbers', async ({ page }) => {
  await openList(page);
  await page.getByRole('button', { name: 'Andersen', exact: true }).click();
  await expect(page.locator('#info header')).toContainText('Midtown Phillips, Minneapolis');
  await expect(row(page, 'Violent crime').locator('td').first()).toHaveText('19.4');
  await expect(row(page, 'Household income').locator('td').first()).toHaveText('$45,417');
});

test('the list changes what the map shows', async ({ page }) => {
  await openList(page);
  await page.getByText('Household income', { exact: true }).first().click();
  await expect(page.locator('#legend b')).toHaveText('Household income');
});

test('search goes to a town in another state', async ({ page }) => {
  await openList(page);
  const newJersey = page.waitForResponse('**/data/34.json');
  await page.locator('#q').fill('Howell, NJ');
  await page.locator('#hits button').first().click();
  expect((await newJersey).ok()).toBe(true);
  await expect(page.locator('#load')).toBeHidden();
});

test('every state has its data file', async ({ request }) => {
  const us = await (await request.get('/data/us.json')).json();
  expect(us.s.id).toHaveLength(51);
  for (const id of us.s.id) {
    const file = await request.head(`/data/${id}.json`);
    expect(file.status(), us.s.n[us.s.id.indexOf(id)]).toBe(200);
    expect(file.headers()['content-type']).toContain('application/json');
  }
});
