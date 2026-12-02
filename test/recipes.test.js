import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, cpSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadSite, build, ROOT } from '../scripts/build.js';
import { prepareRecipe } from '../lib/recipe.js';
import { isLeaf } from '../lib/tree.js';

const { densities, glossary, recipes } = loadSite();
const prepared = Object.fromEntries(recipes.map((r) => [r.id, prepareRecipe(r, densities.foods, glossary)]));

test('there are four recipes and every one passes the checker', () => {
  assert.equal(recipes.length, 4);
  for (const p of Object.values(prepared)) {
    assert.deepEqual(p.errors.map((e) => e.message), [], p.recipe.id);
  }
});

test('every ingredient is printed at exactly one step, the one that uses it', () => {
  for (const p of Object.values(prepared)) {
    const added = p.steps.flatMap((s) => s.adds);
    assert.deepEqual([...added].sort(), p.recipe.ingredients.map((l) => l.id).sort(), p.recipe.id);
  }
});

test('every ingredient shows a second unit, except things you count like bread', () => {
  for (const p of Object.values(prepared)) {
    for (const l of Object.values(p.lines)) {
      if (l.line.food === 'bread') continue;
      assert.ok(l.display.metric, `${p.recipe.id}/${l.line.id} has no metric amount`);
    }
  }
});

test('"while you wait" only appears on waits you can walk away from, at most one per wait', () => {
  for (const p of Object.values(prepared)) {
    for (const s of p.steps) {
      if (s.timer?.whileYouWait) assert.fail(`${s.id}: background timers carry no extra task`);
      if (s.wait?.whileYouWait) {
        assert.equal(typeof s.wait.whileYouWait, 'string');
        assert.ok(!s.wait.attend, `${s.id} needs attention, so it can't offer a task`);
      }
    }
  }
});

test('each extra recipe stresses the format the way the brief asked', () => {
  const noodles = prepared['peanut-sesame-noodles'];
  const branches = noodles.recipe.tree.children.filter((c) => !isLeaf(c) && c.children.length > 1);
  assert.ok(branches.length >= 1 && noodles.recipe.tree.children.some((c) => c.id === 'drain'),
    'noodles: a multi-ingredient sauce and the noodles merge at the last step');

  const soup = prepared['red-lentil-soup'];
  assert.ok(soup.steps.filter((s) => s.wait).length >= 3, 'soup: several timed stovetop steps');
  assert.ok(!soup.recipe.oven, 'soup: no oven');

  const sandwiches = prepared['chickpea-salad-sandwiches'];
  assert.ok(sandwiches.times.totalMax <= 10, 'sandwiches: 10 minutes or less');
  assert.ok(sandwiches.steps.every((s) => !s.wait && !s.timer) && !sandwiches.recipe.oven, 'sandwiches: no heat');

  const brownies = prepared['fudgy-espresso-brownies'];
  assert.deepEqual(brownies.oven, { f: 350, c: 175, errors: [] });
});

test('the build refuses to publish a recipe with a wrong number', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'recipe-grid-'));
  try {
    for (const dir of ['data', 'site']) cpSync(join(ROOT, dir), join(tmp, dir), { recursive: true });
    const broken = JSON.parse(readFileSync(join(ROOT, 'recipes/fudgy-espresso-brownies.json'), 'utf8'));
    broken.ingredients.find((l) => l.id === 'cocoa').metric = '80 g';
    broken.oven.c = 170;
    cpSync(join(ROOT, 'recipes'), join(tmp, 'recipes'), { recursive: true });
    writeFileSync(join(tmp, 'recipes/fudgy-espresso-brownies.json'), JSON.stringify(broken));
    const result = build({ root: tmp, out: join(tmp, 'dist'), log: () => {} });
    assert.equal(result.ok, false);
    const messages = result.failing.flatMap((f) => f.errors).join('\n');
    assert.match(messages, /cocoa powder: 1\/3 cup is about 29 g, but the recipe says 80 g/);
    assert.match(messages, /350°F is 177°C, but the recipe says 170°C/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
