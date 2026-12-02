import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { layoutGrid, cookingSteps, timeline } from '../lib/tree.js';

const card = JSON.parse(readFileSync(new URL('../data/photo-card.json', import.meta.url)));

test('lays the photographed card out with the same merged cells as the photo', () => {
  const g = layoutGrid(card.tree);
  assert.deepEqual(g.rows, ['butter', 'sugar', 'vanilla', 'espresso', 'eggs', 'flour', 'cocoa', 'soda', 'salt']);
  assert.equal(g.columns, 6);
  const shape = g.cells
    .filter((c) => c.kind !== 'ingredient')
    .map((c) => `${c.kind === 'blank' ? 'blank' : c.id} r${c.r} c${c.c} ${c.rowspan}x${c.colspan}`);
  assert.deepEqual(shape, [
    'melt r0 c1 1x1',
    'mix1 r0 c2 4x1',
    'mix2 r0 c3 5x1',
    'fold r0 c4 9x1',
    'bake r0 c5 9x1',
    'blank r1 c1 3x1', // under "melt", beside sugar, vanilla and espresso
    'blank r4 c1 1x2', // beside the eggs
    'blank r5 c1 4x3', // beside flour, cocoa, soda and salt
  ]);
});

test('every grid position is covered exactly once', () => {
  const g = layoutGrid(card.tree);
  const seen = new Map();
  for (const c of g.cells) {
    for (let r = c.r; r < c.r + c.rowspan; r++) {
      for (let k = c.c; k < c.c + c.colspan; k++) {
        const key = `${r},${k}`;
        assert.ok(!seen.has(key), `${key} covered twice`);
        seen.set(key, c);
      }
    }
  }
  assert.equal(seen.size, g.rows.length * g.columns);
});

test('steps come children-first, with only the ingredients added at that step', () => {
  const steps = cookingSteps(card);
  assert.deepEqual(steps.map((s) => s.id), ['pan', 'preheat', 'melt', 'mix1', 'mix2', 'fold', 'bake']);
  const adds = Object.fromEntries(steps.map((s) => [s.id, s.adds]));
  assert.deepEqual(adds.mix1, ['sugar', 'vanilla', 'espresso']);
  assert.deepEqual(adds.mix2, ['eggs']);
  assert.deepEqual(adds.fold, ['flour', 'cocoa', 'soda', 'salt']);
  assert.deepEqual(adds.bake, []);
});

test('prep steps move to the front, before any heat', () => {
  const recipe = {
    tree: {
      id: 'simmer', children: [
        { id: 'fry', children: [{ id: 'chop', prep: true, children: [{ use: 'onion' }] }, { use: 'oil' }] },
        { id: 'rinse', prep: true, children: [{ use: 'lentils' }] },
      ],
    },
  };
  assert.deepEqual(cookingSteps(recipe).map((s) => s.id), ['chop', 'rinse', 'fry', 'simmer']);
});

test('total time counts waits, and background timers overlap other steps', () => {
  const steps = [
    { id: 'oven', active: 1, timer: { min: 12, background: true } },
    { id: 'mix', active: 5 },
    { id: 'bake', active: 2, needs: 'oven', wait: { min: 30, max: 40 } },
  ];
  // Oven is hot at minute 13; mixing ends at 6, so baking starts at 13.
  assert.deepEqual(timeline(steps), { totalMin: 45, totalMax: 55, handsOn: 8 });
  const stirring = [{ id: 'fry', active: 0, wait: { min: 5, attend: true } }];
  assert.deepEqual(timeline(stirring), { totalMin: 5, totalMax: 5, handsOn: 5 });
});
