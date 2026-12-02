// Browser tests: run with `npm run test:e2e` (builds first). Needs Playwright with
// Chromium. Set SCREENSHOTS=1 to save screenshots to .forge/screenshots/.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { serve } from '../scripts/serve.js';
import { ROOT } from '../scripts/build.js';

const require = createRequire(import.meta.url);
let chromium = null;
try {
  ({ chromium } = require('playwright'));
} catch {
  console.log('# Playwright is not installed: run `npm i -D playwright && npx playwright install chromium`');
}

const SHOTS = process.env.SCREENSHOTS ? join(ROOT, '.forge/screenshots') : null;
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const TABLET = { viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true };
const DESKTOP = { viewport: { width: 1366, height: 900 } };

let server;
let browser;
let base;
before(async () => {
  if (!chromium) return;
  server = await serve(join(ROOT, 'dist'), 0);
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch();
  if (SHOTS) mkdirSync(SHOTS, { recursive: true });
});
after(async () => {
  await browser?.close();
  server?.close();
});

// Opens a page in a fresh browser profile and records console errors.
async function open(device, path, { clock = false } = {}) {
  const context = await browser.newContext({ ...device, deviceScaleFactor: SHOTS ? 2 : 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  if (clock) await page.clock.install();
  await page.goto(base + path);
  return { context, page, errors };
}
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, `${name}.png`) }); };
const visibleStep = (page) => page.locator('.step.is-current');
const next = (page) => page.click('.cookbar [data-action="next"]');

const run = chromium ? test : test.skip;

run('phone: one step at a time, with only that step\'s amounts, and the place survives a reload', async () => {
  const { context, page, errors } = await open(PHONE, '/fudgy-espresso-brownies/');
  await assert.doesNotReject(page.getByRole('heading', { name: 'Before you start' }).waitFor());
  assert.match(await page.locator('[data-section="overview"]').innerText(), /⅓ cup\s+29 g\s+unsweetened cocoa powder/);
  await shot(page, 'phone-1-before-you-start');

  await page.click('[data-action="start"]');
  assert.equal(await page.locator('[data-progress-text]').innerText(), 'Step 1 of 8');
  assert.equal(await visibleStep(page).locator('.verb').innerText(), 'Preheat');

  await next(page); // leaving the preheat step starts the oven timer
  assert.match(await page.locator('[data-timer-strip]').innerText(), /Oven heating to 350°F · 175°C/);
  await next(page);
  await next(page);

  const step = visibleStep(page);
  assert.equal(await page.locator('.step:visible').count(), 1);
  assert.equal(await step.locator('.verb').innerText(), 'Mix');
  const rows = await step.locator('.adds li').allInnerTexts();
  assert.deepEqual(rows.map((r) => r.replace(/\s+/g, ' ').trim()), [
    '1 cup 200 g sugar',
    '¼ tsp 1.2 mL vanilla extract',
    '4 tbsp 60 mL espresso or very strong coffee',
  ]);
  assert.equal(await page.locator('.cookbar [data-action="next"]').innerText(), 'Done, next: add the eggs');
  await step.locator('[data-added="sugar"]').check();
  await shot(page, 'phone-2-step-4');

  await page.reload();
  assert.equal(await page.locator('[data-progress-text]').innerText(), 'Step 4 of 8');
  assert.equal(await visibleStep(page).locator('.verb').innerText(), 'Mix');
  assert.equal(await visibleStep(page).locator('[data-added="sugar"]').isChecked(), true);
  assert.match(await page.locator('[data-timer-strip]').innerText(), /Oven heating/);

  // The whole grid is one tap away on a phone.
  await page.click('[data-action="toggle-grid"]');
  assert.equal(await page.locator('table.grid').isVisible(), true);
  assert.deepEqual(errors, []);
  await context.close();
});

run('timers ring on the page, and moving on without one asks first', async () => {
  const { context, page, errors } = await open(PHONE, '/fudgy-espresso-brownies/', { clock: true });
  await page.click('[data-action="start"]');
  for (let i = 0; i < 6; i++) await next(page);
  assert.equal(await visibleStep(page).locator('.verb').innerText(), 'Bake');

  await visibleStep(page).locator('[data-action="timer-start"]').click();
  assert.match(await visibleStep(page).locator('.timer').innerText(), /While you wait, if you like: Wash the saucepan and spatula\./);
  await page.clock.fastForward('30:01');
  const ringing = page.locator('.timer-chip.is-ringing', { hasText: 'Brownies baking' });
  await ringing.waitFor();
  assert.match(await page.locator('body').getAttribute('class'), /is-ringing/);
  assert.ok(Number(await page.locator('body').getAttribute('data-alarms')) >= 1, 'alarm sound played');
  assert.match(await visibleStep(page).locator('.timer').innerText(), /Time's up[\s\S]*Moist crumbs on it means done/);
  await shot(page, 'phone-3-timer-ringing');

  // Both the oven timer and the bake timer have rung by now; stop them.
  while (await page.locator('.timer-chip.is-ringing').count()) {
    await page.locator('.timer-chip.is-ringing [data-action="alarm-stop"]').first().click();
  }
  assert.doesNotMatch((await page.locator('body').getAttribute('class')) ?? '', /is-ringing/);

  await next(page);
  assert.equal(await visibleStep(page).locator('.verb').innerText(), 'Cool');
  await next(page); // the cooling timer isn't running: ask before moving on
  assert.match(await visibleStep(page).locator('.nudge').innerText(), /The timer isn't running yet/);
  assert.equal(await page.locator('.cookbar [data-action="next"]').innerText(), 'Skip the timer and go on');
  await next(page);
  assert.equal(await page.locator('#done-title').isVisible(), true);
  assert.deepEqual(errors, []);
  await context.close();
});

run('a long simmer reminds you to stir', async () => {
  const { context, page, errors } = await open(PHONE, '/red-lentil-soup/', { clock: true });
  await page.click('[data-action="start"]');
  const order = [];
  for (let i = 0; i < 7 && (await visibleStep(page).locator('.verb').innerText()) !== 'Simmer'; i++) {
    order.push(await visibleStep(page).locator('.verb').innerText());
    await next(page);
    if (await visibleStep(page).locator('.nudge').count()) await next(page);
  }
  assert.deepEqual(order, ['Chop', 'Mince', 'Rinse', 'Soften', 'Fry'], 'knife work comes before any heat');
  await visibleStep(page).locator('[data-action="timer-start"]').click();
  await page.clock.fastForward('05:01');
  await page.locator('[data-toast]', { hasText: 'Give the soup a stir' }).waitFor();
  assert.deepEqual(errors, []);
  await context.close();
});

run('desktop: the grid lights up the current step and its ingredients', async () => {
  const { context, page, errors } = await open(DESKTOP, '/fudgy-espresso-brownies/');
  await page.click('[data-action="start"]');
  for (let i = 0; i < 3; i++) await next(page);
  const cell = (id) => page.locator(`td[data-grid-step="${id}"]`);
  assert.equal(await page.locator('table.grid').isVisible(), true);
  assert.equal(await visibleStep(page).isVisible(), true);
  assert.match(await cell('mix').getAttribute('class'), /is-current/);
  assert.match(await cell('mix').innerText(), /now/);
  assert.match(await cell('melt').getAttribute('class'), /is-done/);
  assert.match(await cell('preheat').getAttribute('class'), /is-done/);
  for (const id of ['sugar', 'vanilla', 'espresso']) {
    assert.match(await page.locator(`th[data-grid-ing="${id}"]`).getAttribute('class'), /is-adding/, id);
  }
  assert.doesNotMatch((await page.locator('th[data-grid-ing="butter"]').getAttribute('class')) ?? '', /is-adding/);
  await shot(page, 'desktop-step-4');
  assert.deepEqual(errors, []);
  await context.close();
});

run('tablet: grid on top, step card below', async () => {
  const { context, page, errors } = await open(TABLET, '/peanut-sesame-noodles/');
  await page.click('[data-action="start"]');
  for (let i = 0; i < 4; i++) await next(page);
  assert.equal(await visibleStep(page).locator('.verb').innerText(), 'Whisk');
  const gridBox = await page.locator('table.grid').boundingBox();
  const cardBox = await visibleStep(page).boundingBox();
  assert.ok(gridBox.y < cardBox.y, 'grid above the card');
  await shot(page, 'tablet-noodles-step-5');
  assert.deepEqual(errors, []);
  await context.close();
});

run('every page loads without console errors, and works as a plain list without JavaScript', async () => {
  for (const path of ['/', '/checks.html', '/peanut-sesame-noodles/', '/red-lentil-soup/', '/chickpea-salad-sandwiches/']) {
    const { context, errors } = await open(DESKTOP, path);
    assert.deepEqual(errors, [], path);
    await context.close();
  }
  const context = await browser.newContext({ ...PHONE, javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(`${base}/chickpea-salad-sandwiches/`);
  assert.equal(await page.locator('.step:visible').count(), 5);
  await context.close();
});
