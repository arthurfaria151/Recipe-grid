// Turns a recipe file into everything the pages need, and collects every
// problem that should stop the build.
import { checkLine, checkOven } from './check.js';
import { layoutGrid, cookingSteps, checkSteps, timeline, isLeaf } from './tree.js';

export function prepareRecipe(recipe, foods, glossary = {}) {
  const errors = [];
  const system = recipe.system ?? 'us';

  const lines = {};
  for (const line of recipe.ingredients ?? []) {
    if (lines[line.id]) errors.push({ kind: 'structure', message: `Two ingredients share the id "${line.id}"` });
    const res = checkLine(line, foods, system);
    lines[line.id] = res;
    errors.push(...res.errors);
  }

  const oven = checkOven(recipe.oven);
  errors.push(...oven.errors);

  const used = [];
  (function walk(n) {
    if (isLeaf(n)) used.push(n.use);
    else (n.children ?? []).forEach(walk);
  })(recipe.tree);
  for (const id of Object.keys(lines)) {
    const times = used.filter((u) => u === id).length;
    if (times !== 1) errors.push({ kind: 'structure', message: `"${id}" is used ${times} times in the tree; every ingredient goes in exactly once` });
  }
  for (const u of new Set(used)) {
    if (!lines[u]) errors.push({ kind: 'structure', message: `The tree uses "${u}", which isn't in the ingredient list` });
  }

  let grid = null;
  try {
    grid = layoutGrid(recipe.tree);
  } catch (err) {
    errors.push({ kind: 'structure', message: err.message });
  }
  const steps = cookingSteps(recipe);
  errors.push(...checkSteps(recipe).map((message) => ({ kind: 'structure', message })));
  const times = timeline(steps);

  for (const s of steps) {
    if (s.explain === false || typeof s.explain === 'string') continue;
    if (!glossary[s.verb.toLowerCase()]) {
      errors.push({ kind: 'glossary', message: `"${s.verb}" (step "${s.id}") has no entry in data/glossary.json` });
    }
  }

  const ovenText = oven.f ? `${oven.f}°F · ${oven.c}°C` : '';
  const fill = (text) =>
    String(text ?? '')
      .replaceAll('{oven}', ovenText)
      .replaceAll('{ovenF}', oven.f ? `${oven.f}°F` : '')
      .replaceAll('{ovenC}', oven.c ? `${oven.c}°C` : '');

  const washing = (recipe.equipment ?? []).filter((e) => e.wash).map((e) => e.name);

  return { recipe, system, lines, oven, ovenText, grid, steps, times, washing, fill, glossary, errors };
}
