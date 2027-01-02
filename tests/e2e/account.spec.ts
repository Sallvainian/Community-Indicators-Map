import { execFileSync } from 'node:child_process';
import { expect, type Page, type TestInfo } from '@playwright/test';
// Fails a test when any file the page asks for answers with an error.
import { test } from '@seontechnologies/playwright-utils/network-error-monitor/fixtures';

// These use made-up people and stand-ins for Google, GitHub and Apple
// (worker/test-entry.ts), which the live site does not have.
test.skip(!!process.env.BASE_URL, 'needs the stand-ins');

/** A name nobody has used before: the test database is kept between runs, and tests run side by side. */
const someone = (name: string, info: TestInfo) => `${name}-${info.project.name}-${crypto.randomUUID()}`;

const SIGN_IN_PAGES = {
  Google: 'https://accounts.google.com/**',
  GitHub: 'https://github.com/login/oauth/authorize**',
  Apple: 'https://appleid.apple.com/auth/authorize**',
};

/** Plays the part of the company's own page: says yes straight away and sends the person back. */
async function answerAs(page: Page, company: keyof typeof SIGN_IN_PAGES, person: string) {
  await page.route(SIGN_IN_PAGES[company], async (route) => {
    const asked = new URL(route.request().url()).searchParams;
    const back = asked.get('redirect_uri')!;
    const answer = { code: person, state: asked.get('state')! };
    // Apple sends its answer back as a form, the others as a link.
    const body =
      asked.get('response_mode') === 'form_post'
        ? `<form method="post" action="${back}">${Object.entries(answer)
            .map(([name, value]) => `<input type="hidden" name="${name}" value="${value}">`)
            .join('')}</form><script>document.forms[0].submit()</script>`
        : `<script>location.replace(${JSON.stringify(`${back}?${new URLSearchParams(answer)}`)})</script>`;
    await route.fulfill({ contentType: 'text/html', body });
  });
}

async function openMap(page: Page) {
  await page.goto('/');
  await mapReady(page);
}

async function mapReady(page: Page) {
  await expect(page.locator('#legend b')).toHaveText('Violent crime');
  await expect(page.locator('#load')).toBeHidden();
}

/** The list is open on a computer and closed on a phone. */
async function openList(page: Page) {
  const button = page.locator('#blayers');
  if ((await button.getAttribute('aria-expanded')) !== 'true') await button.click();
}

async function signIn(page: Page, company: keyof typeof SIGN_IN_PAGES, person: string) {
  await answerAs(page, company, person);
  await openMap(page);
  await openList(page);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  const sentBack = page.waitForResponse('**/api/auth/callback/**');
  await page.getByRole('button', { name: `Continue with ${company}` }).click();
  await sentBack;
  await page.waitForURL('/');
  await mapReady(page);
  await openList(page);
  await expect(page.getByRole('heading', { name: 'Your places' })).toBeVisible();
}

/** Goes to a ZIP code and opens the neighborhood in the middle of the screen. */
async function openNeighborhood(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' }); // go straight there
  await openList(page);
  await page.locator('#q').fill('55417');
  await page.locator('#hits button').first().click();
  await expect(page.locator('#load')).toBeHidden();
  await page.locator('#map').press('Enter');
  await expect(page.locator('#info header')).toContainText('Keewaydin, Minneapolis');
}

async function saveAs(page: Page, name: string) {
  await page.getByRole('button', { name: '☆ Save' }).click();
  await page.getByLabel('Name for this place').fill(name);
  await page.getByLabel('Name for this place').press('Enter');
  await expect(page.getByRole('button', { name: '★ Saved' })).toBeFocused();
}

const places = (page: Page) => page.locator('#account li .name');

test('the sign-in card offers Google, GitHub and Apple', async ({ page }) => {
  await openMap(page);
  await openList(page);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  const card = page.getByRole('dialog', { name: 'Sign in to Community Indicators Map' });
  for (const company of ['Google', 'GitHub', 'Apple'])
    await expect(card.getByRole('button', { name: `Continue with ${company}` })).toBeVisible();
  await expect(card).toContainText('Secured by Cloudflare');
  await card.getByRole('button', { name: 'Close' }).click();
  await expect(card).toBeHidden();
});

for (const company of ['Google', 'GitHub', 'Apple'] as const)
  test(`signs in with ${company} and out again`, async ({ page }, info) => {
    await signIn(page, company, someone('ann', info));
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
    await page.reload();
    await mapReady(page);
    await openList(page);
    await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
  });

/** Asks the test database directly, for what the page cannot show. */
function database(sql: string) {
  const where = ['-c', 'wrangler.test.jsonc', '--persist-to', '.wrangler/test'];
  const answer = execFileSync('node_modules/.bin/wrangler', ['d1', 'execute', 'DB', '--local', ...where, '--json', '--command', sql], { encoding: 'utf8' });
  return JSON.parse(answer.slice(answer.indexOf('[')))[0].results;
}

test('the daily cleanup clears sign-ins that have ended and no others', async ({ page, browser, request }, info) => {
  test.slow(); // starts wrangler twice
  const [ann, bob] = [someone('ann', info), someone('bob', info)];
  await signIn(page, 'Google', ann);
  const other = await (await browser.newContext(info.project.use)).newPage();
  await signIn(other, 'Google', bob);
  await other.context().close();

  const ended = database(
    `UPDATE session SET expiresAt = '2020-01-01T00:00:00.000Z' WHERE userId = (SELECT id FROM user WHERE email = '${bob}@example.com') RETURNING id`,
  );
  expect(ended).toHaveLength(1);
  expect((await request.get('/cdn-cgi/handler/scheduled')).ok()).toBe(true); // what Cloudflare does once a day
  const left = database(
    `SELECT u.name FROM session s JOIN user u ON u.id = s.userId WHERE u.email IN ('${ann}@example.com', '${bob}@example.com')`,
  );
  expect(left).toEqual([{ name: ann }]);
});

test('a saved place is kept, and only its owner sees it', async ({ page, browser }, info) => {
  await signIn(page, 'Google', someone('ann', info));
  await openNeighborhood(page);
  await saveAs(page, 'Work');

  await page.reload();
  await mapReady(page);
  await openList(page);
  await expect(places(page)).toHaveText(['Work']);

  const other = await (await browser.newContext(info.project.use)).newPage();
  await signIn(other, 'Google', someone('bob', info));
  await expect(other.locator('#account')).toContainText('Click a place on the map');
  await expect(places(other)).toHaveCount(0);
  await other.context().close();

  await places(page).click();
  await expect(page.locator('#info header')).toContainText('Keewaydin, Minneapolis');
  await page.getByRole('button', { name: '★ Saved' }).click();
  await expect(page.getByRole('button', { name: '☆ Save' })).toBeVisible();
  await expect(places(page)).toHaveCount(0);
});

test('a place can be removed from the list, and brought back', async ({ page }, info) => {
  await signIn(page, 'Google', someone('ann', info));
  await openNeighborhood(page);
  await saveAs(page, 'Work');
  await openList(page);
  await page.getByRole('button', { name: 'Remove Work' }).click();
  await expect(places(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(places(page)).toHaveText(['Work']);

  await page.reload();
  await mapReady(page);
  await openList(page);
  await expect(places(page)).toHaveText(['Work']);
  await page.getByRole('button', { name: 'Remove Work' }).click();
  await expect(places(page)).toHaveCount(0);
  await page.reload();
  await mapReady(page);
  await openList(page);
  await expect(page.locator('#account')).toContainText('Click a place on the map');
});

test('saved places are one even column under the search box, apart from the measures', async ({ page }, info) => {
  await signIn(page, 'Google', someone('ann', info));
  await page.evaluate(async () => {
    const headers = { 'content-type': 'application/json' };
    for (let i = 1; i <= 6; i++)
      await fetch('/api/places', { method: 'POST', headers, body: JSON.stringify({ kind: 't', name: `Place number ${i}`, lng: -93.2 - i / 50, lat: 44.95 }) });
  });
  await page.reload();
  await mapReady(page);
  await openList(page);
  const rows = await page.locator('#account li').evaluateAll((all) => all.map((row) => row.getBoundingClientRect().toJSON()));
  expect(rows).toHaveLength(6);
  const gaps = rows.slice(1).map((row, i) => Math.round(row.top - rows[i].top));
  expect(new Set(gaps).size).toBe(1);
  expect(new Set(rows.map((row) => row.left)).size).toBe(1);
  const box = async (id: string) => (await page.locator(id).boundingBox())!;
  const [q, account, list] = [await box('#q'), await box('#account'), await box('#list')];
  expect(account.y).toBeGreaterThan(q.y + q.height);
  expect(list.y).toBeGreaterThan(account.y + account.height);

  await page.getByRole('button', { name: 'Your places (6)' }).click(); // rolled up, to leave more room
  await expect(places(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Your places (6)' }).click();
  await expect(places(page)).toHaveCount(6);
});

test('a name is shown exactly as it was typed', async ({ page }, info) => {
  await signIn(page, 'GitHub', someone('ann', info));
  await openNeighborhood(page);
  await saveAs(page, 'Grandma <b>& co</b>');
  await openList(page);
  await expect(places(page)).toHaveText(['Grandma <b>& co</b>']);
});

test('a saved city opens as the whole city', async ({ page }, info) => {
  await signIn(page, 'Google', someone('ann', info));
  await page.evaluate(async () => {
    const { m } = await (await fetch('/data/27.json')).json();
    const i = m.n.indexOf('Edina');
    const round = (v: number) => Math.round(v * 1e6) / 1e6;
    const place = { kind: 'm', name: 'Edina, MN', lng: round(m.x[i]), lat: round(m.y[i]) };
    const headers = { 'content-type': 'application/json' };
    await fetch('/api/places', { method: 'POST', headers, body: JSON.stringify(place) });
  });
  await page.reload();
  await mapReady(page);
  await openList(page);
  await places(page).click();
  await expect(page.locator('#info header')).toContainText('Whole city');
  await expect(page.getByRole('button', { name: '★ Saved' })).toBeVisible();
});

test('a saved spot keeps its own neighborhood’s crime numbers', async ({ page }, info) => {
  await signIn(page, 'Google', someone('ann', info));
  // Kenny shares a census area with a bigger neighbor
  const expected = await page.evaluate(async () => {
    const { r } = await (await fetch('/data/nb.json')).json();
    const kenny = r.find((n: { n: string }) => n.n === 'Kenny');
    const [killed, robbed, hurt] = kenny.c['2025'];
    const headers = { 'content-type': 'application/json' };
    await fetch('/api/places', { method: 'POST', headers, body: JSON.stringify({ kind: 't', name: 'My spot', lng: kenny.x, lat: kenny.y }) });
    return Math.round((1e5 * (killed + robbed + hurt)) / kenny.pop) / 100;
  });
  await page.reload();
  await mapReady(page);
  await openList(page);
  await places(page).click();
  await expect(page.locator('#info header')).toContainText('Kenny, Minneapolis');
  await expect(page.locator('#info')).toContainText('Crime here is for all of Kenny');
  const row = page.locator('#info tr').filter({ has: page.getByRole('button', { name: 'Violent crime', exact: true }) });
  const shown = Number(await row.locator('td').first().textContent());
  expect(Math.abs(shown - expected)).toBeLessThan(0.051); // the page rounds to one decimal
});

test('a name being typed survives a redraw, and Escape only cancels the naming', async ({ page }, info) => {
  await signIn(page, 'Google', someone('ann', info));
  await openNeighborhood(page);
  await page.getByRole('button', { name: '☆ Save' }).click();
  const name = page.getByLabel('Name for this place');
  await expect(name).toBeFocused();
  await name.fill('Grand');
  await page.evaluate('card()'); // what happens when the margins finish loading
  await expect(name).toBeFocused();
  await page.keyboard.type('ma');
  await expect(name).toHaveValue('Grandma');
  await page.keyboard.press('Escape');
  await expect(name).toBeHidden();
  await expect(page.getByRole('button', { name: '☆ Save' })).toBeFocused();
  await expect(page.locator('#info header')).toContainText('Keewaydin, Minneapolis');
});

test('clicking Save twice saves once', async ({ page }, info) => {
  await signIn(page, 'Google', someone('ann', info));
  await page.evaluate(`(() => { const o = ST.get('27'), i = o.m.n.indexOf('Edina'); choose({ kind: 'm', o, i, G: o.G, s: o.Mu[i], X: o.m.X[i], Y: o.m.Y[i] }); })()`);
  await page.getByRole('button', { name: '☆ Save' }).evaluate((b: HTMLButtonElement) => { b.click(); b.click(); });
  await expect(page.getByRole('button', { name: '★ Saved' })).toBeVisible();
  await page.reload();
  await mapReady(page);
  await openList(page);
  await expect(places(page)).toHaveCount(1);
});

test('saving while signed out opens the sign-in card', async ({ page }) => {
  await openMap(page);
  await openNeighborhood(page);
  await page.getByRole('button', { name: '☆ Save' }).click();
  await expect(page.getByRole('dialog', { name: 'Sign in to Community Indicators Map' })).toBeVisible();
});

test('a sign-in that is turned down says so', async ({ page }) => {
  await page.goto('/?signin=failed&error=access_denied');
  await expect(page.getByRole('alert')).toHaveText('You were not signed in. Please try again.');
  await expect(page).toHaveURL('/');
});

test('saved places are closed to strangers and to other sites', async ({ request, baseURL }) => {
  const place = { kind: 't', name: 'x', lng: -93, lat: 45 };
  const me = await (await request.get('/api/me')).json();
  expect(me).toMatchObject({ user: null, places: [] });
  const stranger = await request.post('/api/places', { data: place, headers: { origin: baseURL! } });
  expect(stranger.status()).toBe(401);
  const otherSite = await request.post('/api/places', { data: place, headers: { origin: 'https://example.com' } });
  expect(otherSite.status()).toBe(403);
});
