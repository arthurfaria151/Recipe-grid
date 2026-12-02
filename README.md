# Recipe Grid

Recipes laid out as a grid, cooked one step at a time, with every amount printed at the step that uses it. Built for cooks with ADHD: no scrolling back to the ingredient list, your place survives a reload or a locked screen, and timers ring on the page.

The layout comes from tabular recipe cards: ingredients down the left, actions to the right, and each action spans exactly the ingredients it works on. Each recipe is stored once, as a tree, and three views are drawn from it:

1. **Before you start**: every ingredient in two units, the equipment, the oven, the real total and hands-on time, the number of steps, and how many things you'll wash.
2. **Phone cook mode**: one card per action, showing only the ingredients added at that step, with a tap-to-explain line for each verb ("What does 'fold in' mean?").
3. **Tablet and desktop**: the whole grid, with the current action in amber and the amounts you're adding now tinted.

Every metric amount is worked out by the build from USDA densities. If a recipe states a metric amount that is more than 20% off, or an oven temperature more than 5°C off the exact conversion, the build refuses to publish it. Run on the photographed card this project started from, the checker finds its four wrong numbers.

## Quick start

You need Node.js 20 or later.

```bash
npm install
```

```bash
npm run build
```

```bash
npm run serve
```

Then open http://127.0.0.1:8080/. The site is plain static files in `dist/`; any static host serves it as is.

## Tests

```bash
npm test
```

runs the unit tests (units, the checker against the photographed card, the grid layout, the four recipes, the build output).

```bash
npm run test:e2e
```

builds the site and drives it in Chromium: phone cook mode, place kept after a reload, timers ringing (with a fake clock), the stir reminder, the desktop grid highlight, the tablet layout, no console errors, and the no-JavaScript fallback. It needs Playwright; if it isn't installed, run `npm i -D playwright` and then `npx playwright install chromium`. Add `SCREENSHOTS=1` in front to save screenshots to `.forge/screenshots/`.

## Adding a recipe

Write `recipes/<id>.json` (the file name must match the `id`). The fields:

| Field | What it holds |
|---|---|
| `system` | Which spoons and cups the recipe was written with: `us`, `metric` (15 mL tablespoon, 250 mL cup) or `au` (20 mL tablespoon) |
| `oven` | `{ "f": 350 }`, optionally with the `c` the source printed; the build checks it |
| `ingredients` | `{ id, food, amount, name }`, plus an optional `metric` the source printed, which the build checks. `food` must exist in `data/densities.json` |
| `before` | Steps outside the tree, such as preheating; a `timer` with `"background": true` keeps running while you carry on |
| `tree` | The final action. Every action has `id`, `verb`, `short` (used in "Done, next: …"), `text` (continues the verb), `active` minutes and `children`; a leaf is `{ "use": "<ingredient id>" }` |

An action can also have `prep: true` (knife work, rinsing: moved before any heat), `wait: { min, max, label, ready, whileYouWait, remind, attend, adjustable }` for a timer, `needs: "<before step id>"` to wait for a background timer, and `grid` for the cell label, where `{oven}`, `{ovenF}` and `{ovenC}` are filled in from `oven`. Every verb needs an entry in `data/glossary.json`, or an `explain` text on the step.

To add a food, copy its density and FDC ID into `data/densities.json`. Mark liquids `"display": "ml"` so they're shown in millilitres.

## Known limits

1. A timer can't ring while the phone is locked or the browser is in the background on iPhone; the page keeps the screen on while you cook to avoid that, where the browser allows it.
2. Safari can delete saved progress for a site you haven't opened in 7 days.
3. On a tablet held upright, the step card sits under the grid, so a timer button can need a scroll; tapping "Done, next" without starting the timer scrolls to it.
4. Densities are averages; flour scooped from the bag can weigh 15 to 20% more than spooned flour. Things you count (eggs, garlic, onions) are shown as "about".
5. Four recipes, all in US units.

## Later

Paste-to-convert as an optional import marked "Needs a look" until reviewed; scaling servings; a print view; installing as an offline app; more recipes.

## Credits

Densities from cooking-density (MIT) based on USDA FoodData Central (public domain), cross-checked against ExactCup's dataset (CC BY 4.0); fonts under the SIL Open Font License. Details in THIRD_PARTY_NOTICES.md. A licence for this project's own code hasn't been chosen yet.
