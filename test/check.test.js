import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkLine, checkOven } from '../lib/check.js';
import { prepareRecipe } from '../lib/recipe.js';

const foods = JSON.parse(readFileSync(new URL('../data/densities.json', import.meta.url))).foods;
const card = JSON.parse(readFileSync(new URL('../data/photo-card.json', import.meta.url)));

test('the photographed card has exactly four wrong numbers, and the checker finds all four', () => {
  const { errors } = prepareRecipe(card, foods);
  const found = errors.filter((e) => e.kind === 'amount' || e.kind === 'oven');
  assert.equal(found.length, 4, found.map((e) => e.message).join('\n'));

  const byId = Object.fromEntries(found.filter((e) => e.id).map((e) => [e.id, e.ratio]));
  assert.deepEqual(Object.keys(byId).sort(), ['cocoa', 'flour', 'vanilla']);
  assert.ok(Math.abs(byId.cocoa - 2.79) < 0.02, `cocoa ratio ${byId.cocoa}`);
  assert.ok(Math.abs(byId.vanilla - 2.03) < 0.02, `vanilla ratio ${byId.vanilla}`);
  assert.ok(Math.abs(byId.flour - 1.28) < 0.02, `flour ratio ${byId.flour}`);

  const oven = found.find((e) => e.kind === 'oven');
  assert.ok(Math.abs(oven.off + 6.67) < 0.01, `oven off by ${oven.off}`);
  assert.match(oven.message, /350°F is 177°C, but the recipe says 170°C \(6\.7°C low\)/);
});

test('the card\'s other six numbers pass', () => {
  for (const id of ['butter', 'sugar', 'espresso', 'eggs', 'soda', 'salt']) {
    const line = card.ingredients.find((l) => l.id === id);
    const res = checkLine(line, foods, 'us');
    assert.deepEqual(res.errors, [], `${id}: ${res.errors.map((e) => e.message)}`);
  }
});

test('error messages say what the number should be', () => {
  const cocoa = card.ingredients.find((l) => l.id === 'cocoa');
  const [err] = checkLine(cocoa, foods, 'us').errors;
  assert.equal(err.message, "Hershey's cocoa powder: 1/3 cup is about 29 g, but the recipe says 80 g (2.79× too much)");
});

test('the corrected numbers pass', () => {
  const fixed = {
    cocoa: { food: 'cocoa-unsweetened', amount: '1/3 cup', metric: '29 g' },
    flour: { food: 'flour-all-purpose', amount: '1/2 cup', metric: '63 g' },
    vanilla: { food: 'vanilla-extract', amount: '1/4 tsp', metric: '1.2 mL' },
  };
  for (const [id, line] of Object.entries(fixed)) {
    assert.deepEqual(checkLine({ id, name: id, ...line }, foods, 'us').errors, [], id);
  }
  assert.deepEqual(checkOven({ f: 350, c: 175 }).errors, []);
  assert.deepEqual(checkOven({ f: 350, c: 180 }).errors, [], '180°C is the usual European setting for 350°F');
});

test('computes the second unit when the recipe gives only one', () => {
  const show = (line) => checkLine({ id: 'x', name: 'x', ...line }, foods, 'us').display;
  assert.deepEqual(show({ food: 'flour-all-purpose', amount: '1 cup' }), { source: '1 cup', metric: '125 g', approx: false });
  assert.deepEqual(show({ food: 'vanilla-extract', amount: '1/4 tsp' }), { source: '¼ tsp', metric: '1.2 mL', approx: false });
  assert.deepEqual(show({ food: 'butter-unsalted', amount: '4 oz' }), { source: '4 oz', metric: '113 g', approx: false });
  assert.deepEqual(show({ food: 'egg', amount: '2 large' }), { source: '2 large', metric: '100 g', approx: true });
  assert.deepEqual(show({ food: 'garlic', amount: '2 cloves' }), { source: '2 cloves', metric: '6 g', approx: true });
  assert.deepEqual(show({ food: 'bread', amount: '4 slices' }), { source: '4 slices', metric: null, approx: false });
});

test('liquids are shown in millilitres; an Australian tablespoon is 20 mL', () => {
  const line = { id: 'soy', name: 'soy sauce', food: 'soy-sauce', amount: '1 tbsp' };
  assert.equal(checkLine(line, foods, 'us').display.metric, '15 mL');
  assert.equal(checkLine(line, foods, 'au').display.metric, '20 mL');
});

test('refuses lines it cannot compute instead of guessing', () => {
  const res = checkLine({ id: 'x', name: 'x', food: 'no-such-food', amount: '1 cup' }, foods, 'us');
  assert.equal(res.errors[0].kind, 'unreadable');
  const res2 = checkLine({ id: 'y', name: 'y', food: 'noodles-dry', amount: '1 cup' }, foods, 'us');
  assert.match(res2.errors[0].message, /no density/);
});
