// Builds the static HTML pages. Pure functions: data in, strings out.

export const SITE_NAME = 'Recipe Grid';

const ICON_CHECK = '<svg class="ic" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const ICON_BACK = '<svg class="ic" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>';
const FAVICON = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' fill='%23F2F5F3'/%3E%3Cpath d='M4 4h24v24H4zM4 12h24M4 20h24M14 4v24M22 4v24' fill='none' stroke='%2317242A' stroke-width='2'/%3E%3Crect x='22' y='4' width='6' height='24' fill='%23FFB000'/%3E%3C/svg%3E";

export function esc(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

// JSON that is safe inside a <script> element.
export function scriptJson(data) {
  return JSON.stringify(data).replaceAll('<', '\\u003c').replaceAll('>', '\\u003e').replaceAll('&', '\\u0026');
}

export function formatMinutes(lo, hi = lo) {
  const r = (x) => Math.max(5, Math.round(x / 5) * 5);
  const a = r(lo);
  const b = r(hi);
  return a === b ? `about ${a} min` : `${a}–${b} min`;
}

function page({ title, description, root, bodyAttrs = '', main, header = '', after = '', script = true }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="theme-color" content="#F2F5F3">
<link rel="icon" href="${FAVICON}">
<link rel="stylesheet" href="${root}assets/site.css">
<script>document.documentElement.classList.add('js')</script>
</head>
<body ${bodyAttrs}>
<a class="skip" href="#main">Skip to content</a>
${header}
<main id="main">
${main}
</main>
${after}
${script ? `<script src="${root}assets/cook.js" defer></script>` : ''}
</body>
</html>
`;
}

function siteFooter(root) {
  return `<footer class="site-footer">
<p>No ads, no pop-ups, no sign-up. Your progress stays in this browser.</p>
<p><a href="${root}checks.html">How the amounts are checked</a> · <a href="${root}checks.html#sources">Sources and licences</a></p>
</footer>`;
}

// "1 cup" over "200 g", for step cards and checklists.
function amountStack(display) {
  const metric = display.metric ? `${display.approx ? 'about ' : ''}${display.metric}` : '';
  return `<span class="amt"><span class="amt-src">${esc(display.source)}</span>${metric ? `<span class="amt-met">${esc(metric)}</span>` : ''}</span>`;
}

// "1 cup · 200 g", for the grid.
function amountInline(display) {
  const metric = display.metric ? ` · ${display.approx ? 'about ' : ''}${display.metric}` : '';
  return `${esc(display.source)}${esc(metric)}`;
}

function facts(p) {
  const t = p.times;
  return `<ul class="facts">
<li><strong>${esc(formatMinutes(t.totalMin, t.totalMax))}</strong> total</li>
<li><strong>${esc(formatMinutes(t.handsOn).replace('about ', ''))}</strong> hands-on</li>
<li><strong>${p.steps.length}</strong> steps</li>
<li><strong>${p.washing.length}</strong> things to wash</li>
</ul>`;
}

export function renderGrid(p) {
  const { grid, lines } = p;
  const byId = new Map(p.steps.map((s) => [s.id, s]));
  const rows = [];
  for (const s of p.steps.filter((x) => x.kind === 'before')) {
    rows.push(`<tr class="g-before"><td colspan="${grid.columns}" data-grid-step="${esc(s.id)}"><span class="g-tick" aria-hidden="true">${ICON_CHECK}</span>${esc(p.fill(s.grid ?? `${s.verb} ${s.text}`))}<span class="g-state" data-grid-state></span></td></tr>`);
  }
  for (let r = 0; r < grid.rows.length; r++) {
    const cells = grid.cells.filter((c) => c.r === r).map((c) => {
      const span = `${c.rowspan > 1 ? ` rowspan="${c.rowspan}"` : ''}${c.colspan > 1 ? ` colspan="${c.colspan}"` : ''}`;
      if (c.kind === 'ingredient') {
        const l = lines[c.id];
        return `<th scope="row" data-grid-ing="${esc(c.id)}"><span class="g-amt">${amountInline(l.display)}</span> ${esc(l.line.name)}</th>`;
      }
      if (c.kind === 'blank') return `<td class="g-blank"${span}></td>`;
      const s = byId.get(c.id);
      const label = Array.isArray(s.grid) ? s.grid : [s.grid ?? s.verb.toLowerCase()];
      return `<td class="g-act"${span} data-grid-step="${esc(c.id)}">${label.map((x) => esc(p.fill(x))).join('<br>')}<span class="g-state" data-grid-state></span></td>`;
    });
    rows.push(`<tr>${cells.join('')}</tr>`);
  }
  return `<table class="grid">
<caption>Read left to right: each action covers the ingredients beside it.</caption>
<tbody>
${rows.join('\n')}
</tbody>
</table>`;
}

function stepSourceNote(p, s) {
  const shown = s.adds.map((id) => p.lines[id]).filter((l) => l.display.metric);
  if (shown.length === 0) return '';
  const allStated = shown.every((l) => l.line.metric != null);
  const words = allStated ? 'Amounts checked against USDA densities' : 'Grams and millilitres worked out from USDA densities';
  return `<p class="source-note">${ICON_CHECK}<a href="../checks.html#${esc(p.recipe.id)}">${words}</a></p>`;
}

function timerSummary(t) {
  const range = t.max != null && t.max !== t.min ? `${t.min}–${t.max}` : `${t.min}`;
  return `${range} min`;
}

function renderStep(p, s, i) {
  const total = p.steps.length;
  const explain = typeof s.explain === 'string' ? s.explain : s.explain === false ? null : p.glossary[s.verb.toLowerCase()];
  const adds = s.adds.map((id) => p.lines[id]);
  const timer = s.wait ?? s.timer;
  const addsHtml = adds.length
    ? `<ul class="adds" aria-label="What goes in at this step">
${adds.map((l) => `<li><label><input type="checkbox" data-added="${esc(l.line.id)}">${amountStack(l.display)}<span class="name">${esc(l.line.name)}</span></label></li>`).join('\n')}
</ul>`
    : '';
  const timerHtml = timer
    ? `<div class="timer" data-timer-step="${esc(s.id)}"><p class="timer-static">Timer: ${esc(timerSummary(timer))}${s.timer?.background ? ', runs while you carry on' : ''}</p></div>`
    : '';
  return `<li class="step" id="step-${esc(s.id)}" data-step-id="${esc(s.id)}">
<div class="card">
<p class="step-count">Step ${i + 1} of ${total}</p>
<span class="now-tag">Now</span>
<h2 class="verb" tabindex="-1">${esc(s.verb)}</h2>
<p class="text">${esc(p.fill(s.text))}</p>
${explain ? `<details class="explain"><summary>What does “${esc(s.verb.toLowerCase())}” mean?</summary><p>${esc(explain)}</p></details>` : ''}
</div>
${addsHtml}
${timerHtml}
${stepSourceNote(p, s)}
</li>`;
}

export function clientData(p) {
  const t = (x, kind) =>
    x && {
      kind,
      min: x.min,
      max: x.max ?? x.min,
      label: p.fill(x.label ?? ''),
      ready: p.fill(x.ready ?? ''),
      whileYouWait: x.whileYouWait ? p.fill(x.whileYouWait) : null,
      adjustable: !!x.adjustable,
      remind: x.remind ? { every: x.remind.every, text: p.fill(x.remind.text) } : null,
    };
  return {
    id: p.recipe.id,
    title: p.recipe.title,
    steps: p.steps.map((s) => ({
      id: s.id,
      short: s.short,
      adds: s.adds,
      timer: s.wait ? t(s.wait, s.wait.attend ? 'attend' : 'wait') : s.timer ? t(s.timer, 'background') : null,
    })),
  };
}

export function renderRecipe(p) {
  const r = p.recipe;
  const root = '../';
  const ingredients = r.ingredients.map((line) => {
    const l = p.lines[line.id];
    return `<li><label><input type="checkbox" data-have="${esc(line.id)}">${amountStack(l.display)}<span class="name">${esc(line.name)}</span></label></li>`;
  });
  const equipment = (r.equipment ?? []).map((e, i) =>
    `<li><label><input type="checkbox" data-have="equipment-${i}"><span class="name">${esc(e.name)}</span></label></li>`);
  const header = `<div class="head-wrap">
<header class="topbar">
<div class="topbar-row overview-only"><a class="back" href="${root}">${ICON_BACK}All recipes</a></div>
<div class="topbar-row cook-only">
<button type="button" class="back" data-action="overview">${ICON_BACK}<span>${esc(r.title)}</span></button>
<span class="progress-text" data-progress-text>Step 1 of ${p.steps.length}</span>
</div>
<div class="segments cook-only" aria-hidden="true" style="--n:${p.steps.length}">${p.steps.map(() => '<span></span>').join('')}</div>
</header>
<div class="timer-strip" data-timer-strip aria-live="polite"></div>
<div class="toast" data-toast role="status" aria-live="polite" hidden></div>
</div>`;

  const main = `<section class="overview" data-section="overview" aria-labelledby="title">
<h1 id="title">${esc(r.title)}</h1>
<p class="blurb">${esc(r.blurb)}</p>
${facts(p)}
<div class="resume" data-resume hidden></div>
<h2>Before you start</h2>
<p class="lede">Tick off what you have. Nothing is used until a step asks for it, and every step shows its own amounts.</p>
<div class="prep-cols">
<div>
<h3>Ingredients <span class="makes">for ${esc(r.makes)}</span></h3>
<ul class="checklist">
${ingredients.join('\n')}
</ul>
${(r.extras ?? []).map((x) => `<p class="extra">Also: ${esc(x.charAt(0).toLowerCase() + x.slice(1))}.</p>`).join('\n')}
</div>
<div>
<h3>Equipment</h3>
<ul class="checklist">
${equipment.join('\n')}
</ul>
${p.oven.f ? `<p class="extra">Oven: ${esc(p.ovenText)}. Step 1 turns it on.</p>` : ''}
<p class="extra">To wash afterwards: ${esc(p.washing.join(', '))}.</p>
</div>
</div>
<div class="start-row">
<button type="button" class="btn btn-primary btn-big" data-action="start">Start cooking</button>
<p class="small" data-start-note>Your screen stays on and your place is saved while you cook.</p>
</div>
</section>

<section class="grid-section" data-section="grid" aria-labelledby="grid-title">
<h2 id="grid-title" class="grid-title">The whole recipe on one card</h2>
<div class="grid-wrap" role="region" aria-labelledby="grid-title" tabindex="0">
${renderGrid(p)}
</div>
<p class="source-note">${ICON_CHECK}<a href="${root}checks.html#${esc(r.id)}">Every metric amount comes from USDA densities. See how each one is worked out.</a></p>
</section>

<section class="cook" data-section="cook" aria-label="Steps">
<ol class="steps">
${p.steps.map((s, i) => renderStep(p, s, i)).join('\n')}
</ol>
<button type="button" class="btn btn-quiet grid-toggle" data-action="toggle-grid" aria-expanded="false">Show the whole recipe grid</button>
</section>

<section class="finished" data-section="done" aria-labelledby="done-title">
<h2 id="done-title" tabindex="-1">That's everything.</h2>
<p>Enjoy your ${esc(r.title.charAt(0).toLowerCase() + r.title.slice(1))}.</p>
<div class="finished-actions">
<button type="button" class="btn" data-action="back">Back to the last step</button>
<button type="button" class="btn" data-action="restart">Cook it again</button>
<a class="btn btn-primary" href="${root}">All recipes</a>
</div>
</section>`;

  const after = `<div class="cookbar cook-only">
<button type="button" class="btn" data-action="back">Back</button>
<button type="button" class="btn btn-primary" data-action="next" data-next-label>Done, next</button>
</div>
<script type="application/json" id="recipe-data">${scriptJson(clientData(p))}</script>`;

  return page({
    title: `${r.title} · ${SITE_NAME}`,
    description: r.blurb,
    root,
    bodyAttrs: `class="recipe-page" data-mode="overview"`,
    header,
    main,
    after: after + siteFooter(root),
  });
}

export function renderIndex(prepared) {
  const root = './';
  const cards = prepared.map((p) => {
    const r = p.recipe;
    return `<li class="recipe-card" data-recipe-card="${esc(r.id)}">
<h2><a href="${esc(r.id)}/">${esc(r.title)}</a></h2>
<p>${esc(r.blurb)}</p>
<p class="card-facts"><span class="tag">${esc(r.kind)}</span> ${esc(formatMinutes(p.times.totalMin, p.times.totalMax))} · ${p.steps.length} steps · ${p.washing.length} to wash</p>
<p class="card-progress" data-card-progress hidden></p>
</li>`;
  });
  const main = `<section class="hero">
<h1>Every amount, right where you use it.</h1>
<p class="lede">Recipes laid out as a grid. Cook one step at a time: each step shows exactly what goes in, in cups and in grams, so you never scroll back to the ingredient list. Your place is saved, timers ring on the page, and the screen stays on.</p>
<ul class="promise">
<li>${ICON_CHECK}No ads or pop-ups</li>
<li>${ICON_CHECK}No sign-up</li>
<li>${ICON_CHECK}No life story before the recipe</li>
<li>${ICON_CHECK}Grams and millilitres from USDA data</li>
</ul>
</section>
<ul class="recipe-list">
${cards.join('\n')}
</ul>`;
  return page({
    title: `${SITE_NAME}: every amount, right where you use it`,
    description: 'Recipes laid out as a grid, cooked one step at a time with the amounts at each step. Free, no sign-up.',
    root,
    bodyAttrs: 'class="index-page"',
    header: `<header class="topbar"><div class="topbar-row"><span class="brand">${SITE_NAME}</span></div></header>`,
    main,
    after: siteFooter(root),
  });
}

function workings(p, l, foods) {
  const food = foods[l.line.food];
  const c = l.computed;
  const parts = [];
  if (c.source.kind === 'volume') {
    parts.push(`${l.display.source} = ${round(c.millilitres, 1)} mL`);
    if (food.display !== 'ml' && food.gPerMl) parts.push(`× ${round(food.gPerMl, 3)} g/mL = ${round(c.grams, 1)} g`);
  } else if (c.source.kind === 'mass') {
    parts.push(`${l.display.source} = ${round(c.grams, 1)} g (by weight, no density needed)`);
  } else if (c.grams != null) {
    const per = food.counts[c.source.unit];
    parts.push(`${formatCount(c.source.qty)} × ${per.grams} g each (${per.note ?? c.source.unit}) = ${round(c.grams, 1)} g`);
  } else {
    parts.push('counted, not weighed');
  }
  const src = food.fdcId ? `USDA FDC ${food.fdcId}` : esc(food.source);
  const stated = l.line.metric ? ` Recipe states ${l.line.metric}: within 20%.` : '';
  return `${esc(parts.join(' '))}. <span class="muted">${src}.${esc(stated)}</span>`;
}

function formatCount(n) {
  return Number.isInteger(n) ? String(n) : String(n);
}

function round(x, d) {
  const k = 10 ** d;
  return Math.round(x * k) / k;
}

export function renderChecks(prepared, photo, densities) {
  const root = './';
  const foods = densities.foods;
  const photoErrors = photo.errors.filter((e) => e.kind === 'amount' || e.kind === 'oven');
  const photoPassed = photo.recipe.ingredients.length - photoErrors.filter((e) => e.kind === 'amount').length;
  const recipes = prepared.map((p) => `<section id="${esc(p.recipe.id)}" class="check-recipe">
<h2>${esc(p.recipe.title)}</h2>
<div class="table-wrap" role="region" aria-label="Workings for ${esc(p.recipe.title)}" tabindex="0">
<table class="workings">
<thead><tr><th scope="col">Ingredient</th><th scope="col">Shown as</th><th scope="col">Worked out</th></tr></thead>
<tbody>
${p.recipe.ingredients.map((line) => {
    const l = p.lines[line.id];
    return `<tr><th scope="row">${esc(line.name)}</th><td class="mono">${amountInline(l.display)}</td><td>${workings(p, l, foods)}</td></tr>`;
  }).join('\n')}
${p.oven.f ? `<tr><th scope="row">Oven</th><td class="mono">${esc(p.ovenText)}</td><td>${p.oven.f}°F = ${round((p.oven.f - 32) * 5 / 9, 1)}°C, set to the nearest 5°C.</td></tr>` : ''}
</tbody>
</table>
</div>
</section>`);

  const cross = Object.entries(foods)
    .filter(([, f]) => f.crossCheck && f.gPerMl)
    .map(([, f]) => {
      const ours = f.gPerMl * 236.5882365;
      const diff = (ours / f.crossCheck.gramsPerUsCup - 1) * 100;
      return `<tr><th scope="row">${esc(f.name)}</th><td class="mono">${Math.round(ours)} g</td><td class="mono">${f.crossCheck.gramsPerUsCup} g</td><td class="mono">${diff >= 0 ? '+' : ''}${round(diff, 1)}%</td></tr>`;
    });
  const src = densities.sources;

  const main = `<article class="prose">
<h1>How the amounts are checked</h1>
<p class="lede">Every amount on this site is printed twice: the way the recipe was written (cups, spoons, ounces) and in grams or millilitres. Nobody types the second number. The build works it out from each food's density in USDA FoodData Central, and refuses to publish a recipe if a number it was given disagrees by more than 20%, or an oven temperature is more than 5°C off.</p>

<h2>Why: the card this site started from</h2>
<p>The site's layout comes from a photographed brownie card. Run through the same checker, the card fails on ${photoErrors.length} of its numbers:</p>
<ul class="errors">
${photoErrors.map((e) => `<li>${esc(e.message)}</li>`).join('\n')}
</ul>
<p>Its other ${photoPassed} amounts pass. The <a href="fudgy-espresso-brownies/">brownies on this site</a> are that card, corrected.</p>

<h2>Limits</h2>
<ul>
<li>Densities are averages. Flour scooped straight from the bag can weigh 15 to 20% more than flour spooned into the cup, which is why grams are more reliable when you have a scale.</li>
<li>Eggs, garlic, onions and other things you count vary in size, so their weights say "about".</li>
<li>Liquids are shown in millilitres, because that's how a measuring jug is marked.</li>
<li>Tiny amounts (a quarter teaspoon of salt) are shown in grams for completeness; use the spoon.</li>
</ul>

${recipes.join('\n')}

<section id="sources">
<h2>Sources and licences</h2>
<ul>
<li>Densities: <a href="${esc(src['cooking-density'].url)}">cooking-density</a>, ${esc(src['cooking-density'].copyright)}, MIT licence, commit <code>${esc(src['cooking-density'].commit.slice(0, 7))}</code>. It derives each density from USDA portion weights.</li>
<li>USDA FoodData Central, SR Legacy (2018), public domain (CC0 1.0). The FDC number next to each ingredient above is its USDA record.</li>
<li>Cross-check figures: <a href="${esc(src.exactcup.url)}">${esc(src.exactcup.credit)}</a> Ingredient Density Dataset, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. ${esc(src.exactcup.changes)}</li>
<li>Fonts: Atkinson Hyperlegible (Braille Institute of America) and IBM Plex Mono (IBM), both under the SIL Open Font License 1.1.</li>
</ul>
<h3>Cross-check: grams in one US cup</h3>
<div class="table-wrap" role="region" aria-label="Cross-check against a second dataset" tabindex="0">
<table class="workings">
<thead><tr><th scope="col">Food</th><th scope="col">This site</th><th scope="col">ExactCup</th><th scope="col">Difference</th></tr></thead>
<tbody>
${cross.join('\n')}
</tbody>
</table>
</div>
</section>
</article>`;
  return page({
    title: `How the amounts are checked · ${SITE_NAME}`,
    description: 'How every metric amount on Recipe Grid is worked out from USDA densities, with the workings for each recipe.',
    root,
    bodyAttrs: 'class="checks-page"',
    header: `<header class="topbar"><div class="topbar-row"><a class="back" href="${root}">${ICON_BACK}All recipes</a></div></header>`,
    main,
    after: siteFooter(root),
  });
}
