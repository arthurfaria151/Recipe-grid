import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseQuantity, parseAmount, toMillilitres, toGrams, roundMetric, formatQuantity, formatAmount, fahrenheitToCelsius,
} from '../lib/units.js';

test('reads whole numbers, decimals, fractions and mixed numbers', () => {
  assert.equal(parseQuantity('2'), 2);
  assert.equal(parseQuantity('14.5'), 14.5);
  assert.equal(parseQuantity('1/3'), 1 / 3);
  assert.equal(parseQuantity('1 1/2'), 1.5);
  assert.equal(parseQuantity('½'), 0.5);
  assert.equal(parseQuantity('1½'), 1.5);
  assert.equal(parseQuantity('a pinch'), null);
});

test('splits an amount into number, unit and kind', () => {
  assert.deepEqual(parseAmount('1/3 cup'), { qty: 1 / 3, unit: 'cup', kind: 'volume' });
  assert.deepEqual(parseAmount('4 Tbs'), { qty: 4, unit: 'tbsp', kind: 'volume' });
  assert.deepEqual(parseAmount('1/4 tsp.'), { qty: 0.25, unit: 'tsp', kind: 'volume' });
  assert.deepEqual(parseAmount('4 oz'), { qty: 4, unit: 'oz', kind: 'mass' });
  assert.deepEqual(parseAmount('60 mL'), { qty: 60, unit: 'mL', kind: 'volume' });
  assert.deepEqual(parseAmount('2 large'), { qty: 2, unit: 'large', kind: 'count' });
  assert.deepEqual(parseAmount('3 cloves'), { qty: 3, unit: 'clove', kind: 'count' });
  assert.deepEqual(parseAmount('4 slices'), { qty: 4, unit: 'slice', kind: 'count' });
  assert.throws(() => parseAmount('some flour'), /Can't read/);
});

test('a tablespoon depends on the country the recipe came from', () => {
  assert.equal(Math.round(toMillilitres({ qty: 1, unit: 'tbsp' }, 'us') * 100) / 100, 14.79);
  assert.equal(toMillilitres({ qty: 1, unit: 'tbsp' }, 'metric'), 15);
  assert.equal(toMillilitres({ qty: 1, unit: 'tbsp' }, 'au'), 20);
  assert.equal(Math.round(toMillilitres({ qty: 1, unit: 'cup' }, 'us') * 10) / 10, 236.6);
  assert.equal(toMillilitres({ qty: 1, unit: 'cup' }, 'metric'), 250);
  assert.equal(toMillilitres({ qty: 0.5, unit: 'L' }, 'us'), 500);
});

test('mass units need no density', () => {
  assert.equal(Math.round(toGrams({ qty: 4, unit: 'oz' }) * 10) / 10, 113.4);
  assert.equal(Math.round(toGrams({ qty: 1, unit: 'lb' })), 454);
  assert.throws(() => toGrams({ qty: 1, unit: 'cup' }), /isn't a mass unit/);
});

test('rounds to what a kitchen can measure', () => {
  assert.equal(roundMetric(1.232, 'mL'), 1.2);
  assert.equal(roundMetric(9.86, 'mL'), 10, '2 tsp prints as 10 mL, not 9.9');
  assert.equal(roundMetric(44.36, 'mL'), 44);
  assert.equal(roundMetric(59.15, 'mL'), 60);
  assert.equal(roundMetric(946.35, 'mL'), 950);
  assert.equal(roundMetric(113.4, 'g'), 113);
  assert.equal(roundMetric(1.52, 'g'), 1.5);
});

test('prints quantities the way a measuring cup is labelled', () => {
  assert.equal(formatQuantity(0.25), '¼');
  assert.equal(formatQuantity(1 / 3), '⅓');
  assert.equal(formatQuantity(1.5), '1½');
  assert.equal(formatQuantity(14.5), '14½');
  assert.equal(formatQuantity(2), '2');
  assert.equal(formatAmount(parseAmount('2 cups')), '2 cups');
  assert.equal(formatAmount(parseAmount('1 cup')), '1 cup');
  assert.equal(formatAmount(parseAmount('2 cloves')), '2 cloves');
  assert.equal(formatAmount(parseAmount('2 large')), '2 large');
  assert.equal(formatAmount(parseAmount('1/4 tsp')), '¼ tsp');
});

test('converts oven temperatures', () => {
  assert.equal(Math.round(fahrenheitToCelsius(350) * 10) / 10, 176.7);
  assert.equal(fahrenheitToCelsius(212), 100);
});
