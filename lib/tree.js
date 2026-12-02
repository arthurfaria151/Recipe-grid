// A recipe is a tree: leaves are ingredients, every other node is an action on
// its children. The grid and the step-by-step cards both come from this tree.

export function isLeaf(node) {
  return node != null && typeof node.use === 'string';
}

// Lays the tree out as the photo's grid. Rows are the ingredients in reading
// order; column 0 holds the ingredients; an action sits one column right of its
// deepest child and spans exactly the rows of its ingredients. Gaps between a
// shallow child and its parent become blank cells, and blank cells of
// neighbouring children with the same depth merge into one, as on the card.
export function layoutGrid(tree) {
  const rows = [];
  const info = new Map();

  function walk(node) {
    if (isLeaf(node)) {
      const r = rows.length;
      rows.push(node.use);
      return { node, col: 0, r0: r, r1: r, kids: [] };
    }
    if (!Array.isArray(node.children) || node.children.length === 0) {
      throw new Error(`Action "${node.id}" has no ingredients or earlier actions under it`);
    }
    const kids = node.children.map(walk);
    const col = Math.max(...kids.map((k) => k.col)) + 1;
    const me = { node, col, r0: kids[0].r0, r1: kids[kids.length - 1].r1, kids };
    info.set(node.id, me);
    return me;
  }

  const root = walk(tree);
  const cells = [];

  function place(n) {
    if (isLeaf(n.node)) {
      cells.push({ kind: 'ingredient', id: n.node.use, r: n.r0, c: 0, rowspan: 1, colspan: 1 });
      return;
    }
    n.kids.forEach(place);
    cells.push({ kind: 'action', id: n.node.id, r: n.r0, c: n.col, rowspan: n.r1 - n.r0 + 1, colspan: 1 });
    for (let i = 0; i < n.kids.length; ) {
      const k = n.kids[i];
      if (k.col === n.col - 1) { i++; continue; }
      let j = i;
      while (j + 1 < n.kids.length && n.kids[j + 1].col === k.col) j++;
      cells.push({ kind: 'blank', r: k.r0, c: k.col + 1, rowspan: n.kids[j].r1 - k.r0 + 1, colspan: n.col - 1 - k.col });
      i = j + 1;
    }
  }
  place(root);

  cells.sort((a, b) => a.r - b.r || a.c - b.c);
  return { rows, columns: root.col + 1, cells, spans: info };
}

// All action nodes, children before parents (post-order), in reading order.
export function actionsInOrder(tree) {
  const out = [];
  (function walk(node) {
    if (isLeaf(node)) return;
    node.children.forEach(walk);
    out.push(node);
  })(tree);
  return out;
}

// The order you cook in: the "before" steps (oven, pan, water), then every
// action marked prep (knife work, rinsing: done before any heat goes on), then
// the rest children-first. Each step lists only the ingredients added at that
// step, which is what puts every amount where it's used.
export function cookingSteps(recipe) {
  const actions = actionsInOrder(recipe.tree);
  const ordered = [...actions.filter((a) => a.prep), ...actions.filter((a) => !a.prep)];
  const fromTree = ordered.map((node) => ({
    ...stripChildren(node),
    kind: 'action',
    adds: node.children.filter(isLeaf).map((leaf) => leaf.use),
    after: node.children.filter((c) => !isLeaf(c)).map((c) => c.id),
  }));
  const before = (recipe.before ?? []).map((s) => ({ ...s, kind: 'before', adds: [], after: [] }));
  return [...before, ...fromTree];
}

function stripChildren(node) {
  const { children, ...rest } = node;
  return rest;
}

// Problems with the order or the tree's shape. Returns a list of messages.
export function checkSteps(recipe) {
  const problems = [];
  const steps = cookingSteps(recipe);
  const seen = new Set();
  const ids = new Set();
  for (const s of steps) {
    if (!s.id) problems.push('A step has no id');
    if (ids.has(s.id)) problems.push(`Two steps share the id "${s.id}"`);
    ids.add(s.id);
    for (const a of s.after) {
      if (!seen.has(a)) problems.push(`"${s.id}" comes before "${a}", which it depends on (a prep step can't wait for a non-prep one)`);
    }
    if (s.needs && !steps.some((t) => t.id === s.needs && t.timer?.background)) {
      problems.push(`"${s.id}" needs "${s.needs}", which isn't a background timer`);
    }
    for (const t of [s.wait, s.timer]) {
      if (t && !(t.min > 0)) problems.push(`"${s.id}" has a timer without minutes`);
      if (t && t.max != null && t.max < t.min) problems.push(`"${s.id}" has a timer whose max is below its min`);
    }
    if (s.wait?.whileYouWait && s.wait.attend) problems.push(`"${s.id}" asks for attention and also offers a "while you wait" task`);
    if (!s.verb || !s.text || !s.short) problems.push(`"${s.id}" needs a verb, a text and a short label`);
    seen.add(s.id);
  }
  return problems;
}

// Hands-on minutes and the total, as a range. Background timers (oven, pot of
// water) run while you do other steps; a step that needs one waits for it.
export function timeline(steps) {
  let lo = 0;
  let hi = 0;
  let handsOn = 0;
  const ready = {};
  for (const s of steps) {
    if (s.needs && ready[s.needs]) {
      lo = Math.max(lo, ready[s.needs].lo);
      hi = Math.max(hi, ready[s.needs].hi);
    }
    const active = s.active ?? 0;
    handsOn += active;
    lo += active;
    hi += active;
    if (s.timer?.background) {
      ready[s.id] = { lo: lo + s.timer.min, hi: hi + (s.timer.max ?? s.timer.min) };
    }
    if (s.wait) {
      lo += s.wait.min;
      hi += s.wait.max ?? s.wait.min;
      if (s.wait.attend) handsOn += s.wait.min;
    }
  }
  return { totalMin: lo, totalMax: hi, handsOn };
}
