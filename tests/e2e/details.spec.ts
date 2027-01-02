import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
// Fails a test when any file the page asks for answers with an error.
import { test } from '@seontechnologies/playwright-utils/network-error-monitor/fixtures';

/** The list is open on a computer and closed on a phone. */
async function openList(page: Page) {
  const button = page.locator('#blayers');
  if ((await button.getAttribute('aria-expanded')) !== 'true') await button.click();
}

async function search(page: Page, text: string) {
  await openList(page);
  await page.locator('#q').fill(text);
  await page.locator('#hits button').first().click();
  await expect(page.locator('#load')).toBeHidden();
}

/** Opens Keewaydin, a Minneapolis neighborhood. */
async function openKeewaydin(page: Page) {
  await search(page, '55417');
  await page.locator('#map').press('Enter');
  await expect(page.locator('#info header')).toContainText('Keewaydin, Minneapolis');
}

const measure = (page: Page, name: string) => page.locator('#info').getByRole('button', { name, exact: true });
const how = (page: Page, name: string) => page.getByRole('button', { name: `How sure is this? ${name}`, exact: true });
const pop = (page: Page) => page.locator('#pop');
const over = (page: Page) => page.locator('#info .over');
const columns = (page: Page) => page.locator('#info thead b');

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); // go straight there
  await page.goto('/');
  await expect(page.locator('#legend b')).toHaveText('Violent crime');
  await expect(page.locator('#load')).toBeHidden();
});

test('a survey number comes with its margin of error, kept closed until asked for', async ({ page }) => {
  await openKeewaydin(page);
  await expect(pop(page)).toBeHidden();
  await how(page, 'Household income').click();
  // The Census Bureau's own numbers for census tract 27053011800, table B19013
  await expect(pop(page)).toContainText('$125,500');
  await expect(pop(page)).toContainText('±$20,316');
  await expect(pop(page)).toContainText('2020 to 2024, table B19013');
  await expect(pop(page)).not.toContainText('formula');

  await how(page, 'People in poverty').click();
  await expect(pop(page)).toContainText('worked out from those with its own formula');
  await how(page, 'People in poverty').click();
  await expect(pop(page)).toBeHidden();
});

test('crime says what the reports leave out instead of a margin', async ({ page }) => {
  await openKeewaydin(page);
  await how(page, 'Violent crime').click();
  await expect(pop(page)).toContainText('there is no margin of error');
  await expect(pop(page)).toContainText('Rapes are left out');
  await expect(pop(page)).toContainText('Minneapolis: the police reported all 12 months of 2025');
  await expect(pop(page)).not.toContainText('±');
});

test('the details open on hover and close again', async ({ page }, info) => {
  test.skip(info.project.name === 'phone', 'nothing to hover with');
  await openKeewaydin(page);
  await how(page, 'Rent').hover();
  await expect(pop(page)).toContainText('table B25064');
  await page.mouse.move(700, 20);
  await expect(pop(page)).toBeHidden();
});

test('a measure shows what it was before, only where that is a fair comparison', async ({ page }) => {
  await openKeewaydin(page);
  await measure(page, 'Household income').click();
  await expect(over(page).getByRole('img')).toHaveAttribute('aria-label', /2015 to 2019, \$[\d,]+ ±.*2020 to 2024, \$125,500 ±\$20,316/);
  await expect(over(page)).toContainText('2024 dollars');
  await expect(over(page)).toContainText('margin of error');

  await measure(page, 'White').click();
  await expect(over(page)).toContainText('changed its questions on race');
  await expect(over(page).getByRole('img')).toHaveCount(0);
  await measure(page, 'Obesity').click();
  await expect(over(page)).toContainText('can’t be used to follow change over time');
});

test('years the FBI calls incomplete are left out', async ({ request }) => {
  const us = await (await request.get('/data/us.json')).json();
  const { s, us: country } = await (await request.get('/data/more/us.json')).json();
  const [violent] = s.f;
  const florida = violent[us.s.ab.indexOf('FL')];
  expect(country.f[0][0]).toHaveLength(10); // 2016 to 2025
  expect(country.f[0][0][5]).toBeNull(); // 2021
  expect(florida.slice(0, 5).every((v: number) => v > 0)).toBe(true);
  expect(florida.slice(5)).toEqual([null, null, null, null, null]);
});

test('compares three places side by side', async ({ page }) => {
  await openKeewaydin(page);
  await page.getByRole('button', { name: 'Compare with other places' }).click();
  await expect(columns(page)).toHaveText(['Keewaydin']);
  await search(page, 'Edina, MN');
  await expect(columns(page)).toHaveText(['Keewaydin', 'Edina']);
  await search(page, 'Howell, NJ');
  await expect(columns(page)).toHaveText(['Keewaydin', 'Edina', 'Howell']);

  const income = page.locator('#info tr').filter({ has: page.getByRole('button', { name: 'Household income', exact: true }) }).locator('td');
  await expect(income).toHaveText(['$125,500', '$128,767', '$134,854', '$80,734']);
  // Police records and the FBI's numbers are not the same thing, and say so
  const violent = page.locator('#info tr').filter({ has: page.getByRole('button', { name: 'Violent crime', exact: true }) }).locator('td');
  await expect(violent.first()).toHaveText('3.9*');
  await expect(page.locator('#info')).toContainText('* From city police records');

  await how(page, 'People in poverty').click();
  await expect(pop(page)).toContainText('Keewaydin and Edina are too close to call');
  await page.keyboard.press('Escape');

  await search(page, 'St. Paul, MN'); // a fourth
  await expect(page.locator('#info header')).toContainText('Three is the most');
  await expect(columns(page)).toHaveCount(3);

  await page.getByRole('button', { name: 'Take Edina out' }).click();
  await expect(columns(page)).toHaveText(['Keewaydin', 'Howell']);
  await page.getByRole('button', { name: 'Done comparing' }).click();
  await expect(page.locator('#info header')).toContainText('Keewaydin, Minneapolis');
});

test('two neighborhoods in the same census area can be compared', async ({ page }) => {
  await page.evaluate(`(() => {
    const n = NB.r.findIndex((r) => r.n === 'Kenny'), k = NB.r[n], t = tractAt(k.X, k.Y), b = t.o.T[t.i].bb, steps = [...Array(40).keys()];
    let other; // a point in the same census area but another neighborhood
    for (const i of steps) for (const j of steps) {
      const X = t.o.G.ox + b[0] + (b[2] - b[0]) * i / 39, Y = t.o.G.oy + b[1] + (b[3] - b[1]) * j / 39, q = nbAt(X, Y), u = tractAt(X, Y);
      if (!other && q >= 0 && q !== n && u && u.i === t.i) other = { X, Y, q };
    }
    const pick = (i, X, Y) => choose({ kind: 'n', i, G: NB.G, s: NB.N[i], X, Y });
    pick(n, k.X, k.Y); compare(); pick(other.q, other.X, other.Y); pick(other.q, other.X, other.Y);
  })()`);
  await expect(columns(page)).toHaveCount(2); // the repeated click adds nothing
  await expect(columns(page).first()).toHaveText('Kenny');
});

test('everything works from the keyboard', async ({ page }) => {
  const middle = () => page.evaluate('[view.cx, view.cy]') as Promise<number[]>;
  const [x, y] = await middle();
  await page.keyboard.press('ArrowRight'); // nothing is selected yet
  await page.keyboard.press('ArrowDown');
  const moved = await middle();
  expect(moved[0]).toBeGreaterThan(x);
  expect(moved[1]).toBeGreaterThan(y);

  await page.keyboard.press('Tab');
  await expect(page.locator('#map')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(page.locator('#info')).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Put this panel away' })).toBeFocused();

  const control = how(page, 'Violent crime');
  // Asked of the page in one go: late numbers redraw the card, and a button found a moment ago may be a replaced one
  const on = () => page.evaluate(() => document.activeElement?.getAttribute('aria-label'));
  while ((await on()) !== 'How sure is this? Violent crime') {
    await page.keyboard.press('Tab');
    const ring = await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle);
    expect(ring).toBe('solid');
  }
  for (const key of ['Enter', 'Space']) {
    await page.keyboard.press(key);
    await expect(pop(page)).toBeVisible();
    await expect(control).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');
    await expect(pop(page)).toBeHidden();
    await expect(control).toBeFocused();
    await expect(page.locator('#info')).toBeVisible(); // only the details close
  }
  // Choosing a measure redraws the card, and must not lose the place in it
  await measure(page, 'Property crime').focus();
  await page.keyboard.press('Enter');
  await expect(measure(page, 'Property crime')).toBeFocused();
  await expect(page.locator('#legend b')).toHaveText('Property crime');
});

test('the keyboard stays on Save when late numbers redraw the card', async ({ page }) => {
  let arrive = () => {};
  const late = new Promise<void>((resolve) => (arrive = resolve));
  await page.route('**/data/more/*.json', async (route) => {
    await late;
    await route.continue();
  });
  await openKeewaydin(page);
  await measure(page, 'Household income').click();
  const save = page.getByRole('button', { name: '☆ Save' });
  await save.focus();
  await expect(page.locator('#info')).toContainText('Loading…');
  arrive();
  await expect(page.locator('#info')).not.toContainText('Loading…');
  await expect(save).toBeFocused();
});

test('outlines stay quiet until a place is pointed at or selected', async ({ page }, info) => {
  /** How much of the map is the strong black that only the hovered and selected places get. */
  const strong = () =>
    page.locator('#map').evaluate((canvas: HTMLCanvasElement) => {
      const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
      let n = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i] === 0x1a && data[i + 1] === 0x1a && data[i + 2] === 0x1a) n++;
      return n;
    });
  const edina = (await page.evaluate(`(() => { const o = ST.get('27'), i = o.m.n.indexOf('Edina'); return [sx(o.m.X[i]), sy(o.m.Y[i])]; })()`)) as number[];
  expect(await strong()).toBe(0);
  let hovered = 0;
  if (info.project.name === 'computer') {
    await page.mouse.move(edina[0], edina[1]);
    await expect.poll(strong).toBeGreaterThan(200);
    hovered = await strong();
    await page.mouse.move(edina[0], 5);
  }
  await page.evaluate(`(() => { const o = ST.get('27'), i = o.m.n.indexOf('Edina'); choose({ kind: 'm', o, i, G: o.G, s: o.Mu[i], X: o.m.X[i], Y: o.m.Y[i] }); fold(true); hover = null; redraw(); })()`);
  await expect.poll(strong).toBeGreaterThan(Math.max(300, hovered * 1.3));
});

test('every state has its margins and earlier years, in the same order as the map', () => {
  const read = (name: string) => JSON.parse(readFileSync(`site/data/${name}.json`, 'utf8'));
  for (const id of read('us').s.id) {
    const [now, more] = [read(id), read(`more/${id}`)];
    expect(more.t.m.income, id).toHaveLength(now.t.id.length);
    expect(more.m.m.income, id).toHaveLength(now.m.n.length);
    // a number on the map always has a margin, or a mark that says there is none
    for (const list of ['t', 'm'])
      expect(now[list].v.income.every((v: number | null, i: number) => (v == null) === (more[list].m.income[i] == null)), id).toBe(true);
  }
});
