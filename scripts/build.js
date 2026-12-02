// Checks every recipe and writes the static site to dist/.
// Usage: node scripts/build.js [--check-only] [--out <dir>]
import { readFileSync, readdirSync, mkdirSync, writeFileSync, copyFileSync, rmSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { prepareRecipe } from '../lib/recipe.js';
import { renderIndex, renderRecipe, renderChecks } from '../lib/render.js';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

// Order on the home page.
const ORDER = ['fudgy-espresso-brownies', 'peanut-sesame-noodles', 'red-lentil-soup', 'chickpea-salad-sandwiches'];

export function loadSite(root = ROOT) {
  const densities = readJson(join(root, 'data/densities.json'));
  const glossary = readJson(join(root, 'data/glossary.json'));
  const recipes = readdirSync(join(root, 'recipes'))
    .filter((f) => f.endsWith('.json'))
    .map((f) => {
      const r = readJson(join(root, 'recipes', f));
      if (`${r.id}.json` !== f) throw new Error(`recipes/${f}: the id must match the file name ("${r.id}")`);
      return r;
    })
    .sort((a, b) => (ORDER.indexOf(a.id) + 1 || 99) - (ORDER.indexOf(b.id) + 1 || 99) || a.title.localeCompare(b.title));
  const photo = readJson(join(root, 'data/photo-card.json'));
  return { densities, glossary, recipes, photo };
}

const FONTS = [
  ['@fontsource/atkinson-hyperlegible', ['atkinson-hyperlegible-latin-400-normal.woff2', 'atkinson-hyperlegible-latin-700-normal.woff2']],
  ['@fontsource/ibm-plex-mono', ['ibm-plex-mono-latin-400-normal.woff2', 'ibm-plex-mono-latin-600-normal.woff2']],
];

export function build({ root = ROOT, out = join(root, 'dist'), checkOnly = false, log = console.log } = {}) {
  const { densities, glossary, recipes, photo } = loadSite(root);
  const prepared = recipes.map((r) => prepareRecipe(r, densities.foods, glossary));
  const failing = prepared.filter((p) => p.errors.length > 0);
  if (failing.length > 0) {
    return { ok: false, failing: failing.map((p) => ({ id: p.recipe.id, errors: p.errors.map((e) => e.message) })) };
  }
  if (checkOnly) return { ok: true, prepared };

  const photoChecked = prepareRecipe(photo, densities.foods, glossary);

  // The output folder is deleted first, so never accept the project itself or a parent of it.
  const target = resolve(out);
  if (resolve(root).startsWith(target) || existsSync(join(target, 'package.json'))) {
    throw new Error(`Refusing to build into ${target}: it holds the project, and the build empties its output folder`);
  }
  rmSync(target, { recursive: true, force: true });
  mkdirSync(join(out, 'assets', 'fonts'), { recursive: true });
  writeFileSync(join(out, 'index.html'), renderIndex(prepared));
  writeFileSync(join(out, 'checks.html'), renderChecks(prepared, photoChecked, densities));
  for (const p of prepared) {
    mkdirSync(join(out, p.recipe.id), { recursive: true });
    writeFileSync(join(out, p.recipe.id, 'index.html'), renderRecipe(p));
  }
  copyFileSync(join(root, 'site/site.css'), join(out, 'assets/site.css'));
  copyFileSync(join(root, 'site/cook.js'), join(out, 'assets/cook.js'));

  const missingFonts = [];
  for (const [pkg, files] of FONTS) {
    const dir = join(root, 'node_modules', pkg);
    if (!existsSync(dir)) { missingFonts.push(pkg); continue; }
    for (const f of files) copyFileSync(join(dir, 'files', f), join(out, 'assets/fonts', f));
    copyFileSync(join(dir, 'LICENSE'), join(out, 'assets/fonts', `LICENSE-${pkg.split('/')[1]}.txt`));
  }
  if (missingFonts.length) log(`Fonts not installed (${missingFonts.join(', ')}); run npm install. The site falls back to system fonts.`);
  return { ok: true, prepared, out };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const outIdx = args.indexOf('--out');
  const result = build({ checkOnly: args.includes('--check-only'), out: outIdx >= 0 ? resolve(args[outIdx + 1]) : undefined });
  if (!result.ok) {
    console.error('Build refused: these numbers or steps need fixing.\n');
    for (const f of result.failing) {
      console.error(`recipes/${f.id}.json`);
      for (const e of f.errors) console.error(`  ✗ ${e}`);
    }
    process.exit(1);
  }
  const n = result.prepared.length;
  const lines = result.prepared.reduce((sum, p) => sum + Object.keys(p.lines).length, 0);
  console.log(`✓ ${n} recipes, ${lines} amounts checked${result.out ? `, written to ${result.out}` : ''}`);
}
