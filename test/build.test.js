import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, existsSync, rmSync, cpSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, ROOT } from '../scripts/build.js';

let out;
let result;
before(() => {
  out = mkdtempSync(join(tmpdir(), 'recipe-grid-dist-'));
  result = build({ out, log: () => {} });
});
after(() => rmSync(out, { recursive: true, force: true }));

const read = (p) => readFileSync(join(out, p), 'utf8');
const IDS = ['fudgy-espresso-brownies', 'peanut-sesame-noodles', 'red-lentil-soup', 'chickpea-salad-sandwiches'];

test('writes a home page, a checks page and one page per recipe', () => {
  assert.equal(result.ok, true);
  for (const p of ['index.html', 'checks.html', 'assets/site.css', 'assets/cook.js', ...IDS.map((id) => `${id}/index.html`)]) {
    assert.ok(existsSync(join(out, p)), p);
  }
});

test('pages load nothing from other sites: no trackers, no font services', () => {
  for (const p of ['index.html', 'checks.html', ...IDS.map((id) => `${id}/index.html`)]) {
    const html = read(p);
    const loaded = [...html.matchAll(/<(?:script|link|img|iframe)[^>]+(?:src|href)="(https?:[^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(loaded, [], p);
  }
  const css = read('assets/site.css');
  assert.doesNotMatch(css, /url\((['"])?https?:/);
});

test('each ingredient checkbox appears in exactly one step card', () => {
  for (const id of IDS) {
    const html = read(`${id}/index.html`);
    const data = JSON.parse(html.match(/<script type="application\/json" id="recipe-data">(.*?)<\/script>/s)[1]);
    const ingredientIds = data.steps.flatMap((s) => s.adds);
    for (const ing of ingredientIds) {
      const n = html.split(`data-added="${ing}"`).length - 1;
      assert.equal(n, 1, `${id}: "${ing}" is in ${n} step cards`);
    }
  }
});

test('the brownie grid keeps the photo\'s merged cells, plus the added cooling column', () => {
  const html = read('fudgy-espresso-brownies/index.html');
  assert.match(html, /data-grid-step="melt">melt/);
  assert.match(html, /<td class="g-act" rowspan="4" data-grid-step="mix">mix/);
  assert.match(html, /<td class="g-act" rowspan="5" data-grid-step="mix-eggs">mix/);
  assert.match(html, /<td class="g-act" rowspan="9" data-grid-step="fold">fold in/);
  assert.match(html, /<td class="g-act" rowspan="9" data-grid-step="bake">bake<br>350°F<br>175°C<br>30–40 min/);
  assert.match(html, /<td class="g-blank" rowspan="4" colspan="3"><\/td>/);
  assert.match(html, /⅓ cup · 29 g<\/span> unsweetened cocoa powder/);
});

// Everything here happens inside a temporary folder, so a broken guard can only empty that.
test('refuses to build into a folder holding the project, which it would otherwise empty', () => {
  const parent = mkdtempSync(join(tmpdir(), 'recipe-grid-guard-'));
  try {
    const root = join(parent, 'project');
    for (const dir of ['data', 'site', 'recipes']) cpSync(join(ROOT, dir), join(root, dir), { recursive: true });
    writeFileSync(join(root, 'package.json'), '{}');
    assert.throws(() => build({ root, out: root, log: () => {} }), /Refusing to build/);
    assert.throws(() => build({ root, out: parent, log: () => {} }), /Refusing to build/);
    assert.ok(existsSync(join(root, 'package.json')) && existsSync(join(root, 'recipes')));
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
});

test('the checks page shows the photographed card\'s four errors', () => {
  const html = read('checks.html');
  const items = html.match(/<ul class="errors">(.*?)<\/ul>/s)[1].match(/<li>/g);
  assert.equal(items.length, 4);
  assert.match(html, /Its other 6 amounts pass/);
});
