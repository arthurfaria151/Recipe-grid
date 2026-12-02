// Units, amounts and rounding. Everything here is pure and has no I/O.

// Spoon and cup sizes in millilitres, by measuring system. A recipe says which
// system it was written in, because "1 tbsp" is 14.8 mL in the US, 15 mL in
// most metric countries and 20 mL in Australia.
export const VOLUME_SYSTEMS = {
  us: { tsp: 4.92892159375, tbsp: 14.78676478125, cup: 236.5882365, 'fl oz': 29.5735295625 },
  metric: { tsp: 5, tbsp: 15, cup: 250 },
  au: { tsp: 5, tbsp: 20, cup: 250 },
};

// Units that mean the same everywhere.
export const METRIC_VOLUME_ML = { mL: 1, L: 1000 };
export const MASS_G = { g: 1, kg: 1000, oz: 28.349523125, lb: 453.59237 };

const UNIT_ALIASES = {
  teaspoon: 'tsp', teaspoons: 'tsp', tsp: 'tsp', 'tsp.': 'tsp', t: 'tsp',
  tablespoon: 'tbsp', tablespoons: 'tbsp', tbsp: 'tbsp', 'tbsp.': 'tbsp', tbs: 'tbsp', 'tbs.': 'tbsp', tb: 'tbsp', T: 'tbsp',
  cup: 'cup', cups: 'cup', c: 'cup',
  'fl oz': 'fl oz', 'fl. oz': 'fl oz', 'fl. oz.': 'fl oz', 'fluid ounce': 'fl oz', 'fluid ounces': 'fl oz',
  ml: 'mL', mL: 'mL', millilitre: 'mL', millilitres: 'mL', milliliter: 'mL', milliliters: 'mL',
  l: 'L', L: 'L', litre: 'L', litres: 'L', liter: 'L', liters: 'L',
  g: 'g', gram: 'g', grams: 'g', kg: 'kg', kilogram: 'kg', kilograms: 'kg',
  oz: 'oz', 'oz.': 'oz', ounce: 'oz', ounces: 'oz', lb: 'lb', lbs: 'lb', pound: 'lb', pounds: 'lb',
};

const VULGAR = { '¼': 0.25, '½': 0.5, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125, '⅜': 0.375, '⅝': 0.625, '⅞': 0.875 };

// Reads "1", "1.5", "1/3", "1 1/2", "1½" or "½". Returns null if it isn't a number.
export function parseQuantity(text) {
  const s = String(text).trim();
  let m = s.match(/^(\d+)\s*([¼½¾⅓⅔⅛⅜⅝⅞])$/);
  if (m) return Number(m[1]) + VULGAR[m[2]];
  if (s.length === 1 && s in VULGAR) return VULGAR[s];
  m = s.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (m) return Number(m[1]) + Number(m[2]) / Number(m[3]);
  m = s.match(/^(\d+)\/(\d+)$/);
  if (m) return Number(m[1]) / Number(m[2]);
  m = s.match(/^\d+(\.\d+)?$/);
  if (m) return Number(s);
  return null;
}

// Splits "1 1/2 cups" into { qty: 1.5, unit: 'cup', kind: 'volume' }.
// Anything that isn't a known unit is a count word: "2 large", "3 cloves".
export function parseAmount(text) {
  const s = String(text).trim().replace(/\s+/g, ' ');
  const m = s.match(/^(\d+\s+\d+\/\d+|\d+\/\d+|\d+\s*[¼½¾⅓⅔⅛⅜⅝⅞]|[¼½¾⅓⅔⅛⅜⅝⅞]|\d+(?:\.\d+)?)\s*(.*)$/);
  if (!m) throw new Error(`Can't read the amount "${text}"`);
  const qty = parseQuantity(m[1]);
  if (qty === null || !(qty > 0)) throw new Error(`Can't read the number in "${text}"`);
  const word = m[2].trim();
  if (word === '') return { qty, unit: 'each', kind: 'count' };
  const unit = UNIT_ALIASES[word] ?? UNIT_ALIASES[word.toLowerCase()];
  if (unit) {
    if (unit in MASS_G) return { qty, unit, kind: 'mass' };
    return { qty, unit, kind: 'volume' };
  }
  return { qty, unit: singular(word.toLowerCase()), kind: 'count' };
}

function singular(word) {
  if (word.endsWith('ies')) return word.slice(0, -3) + 'y';
  if (/(ch|sh|s|x)es$/.test(word)) return word.slice(0, -2);
  if (word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
  return word;
}

export function toMillilitres({ qty, unit }, system = 'us') {
  if (unit in METRIC_VOLUME_ML) return qty * METRIC_VOLUME_ML[unit];
  const table = VOLUME_SYSTEMS[system];
  if (!table) throw new Error(`Unknown measuring system "${system}"`);
  if (!(unit in table)) throw new Error(`"${unit}" isn't a volume in the ${system} system`);
  return qty * table[unit];
}

export function toGrams({ qty, unit }) {
  if (!(unit in MASS_G)) throw new Error(`"${unit}" isn't a mass unit`);
  return qty * MASS_G[unit];
}

export function fahrenheitToCelsius(f) {
  return ((f - 32) * 5) / 9;
}

// Rounds a metric amount to something you can measure, without hiding errors:
// small amounts keep one decimal, bigger ones lose precision you can't measure.
export function roundMetric(value, unit) {
  if (!(value > 0)) return 0;
  if (value < 10) {
    const whole = Math.round(value);
    // 2 tsp is 9.86 mL; print 10 rather than 9.9 when that's within 2%.
    if (whole > 0 && Math.abs(value - whole) / value < 0.02) return whole;
    return Math.round(value * 10) / 10;
  }
  if (unit === 'mL') {
    if (value < 50) return Math.round(value);
    if (value < 250) return Math.round(value / 5) * 5;
    return Math.round(value / 10) * 10;
  }
  return Math.round(value);
}

export function formatMetric(value, unit) {
  return `${roundMetric(value, unit)} ${unit}`;
}

const FRACTIONS = [
  [1 / 8, '⅛'], [1 / 4, '¼'], [1 / 3, '⅓'], [3 / 8, '⅜'], [1 / 2, '½'],
  [5 / 8, '⅝'], [2 / 3, '⅔'], [3 / 4, '¾'], [7 / 8, '⅞'],
];

// 1.5 → "1½", 0.333 → "⅓", 14.5 → "14½", 2 → "2".
export function formatQuantity(qty) {
  const whole = Math.floor(qty + 1e-9);
  const frac = qty - whole;
  if (frac < 1e-6) return String(whole);
  const hit = FRACTIONS.find(([v]) => Math.abs(v - frac) < 0.01);
  if (hit) return whole === 0 ? hit[1] : `${whole}${hit[1]}`;
  return String(Math.round(qty * 100) / 100);
}

// "1 cup", "2 large", "4 oz", "1½ cups"
export function formatAmount({ qty, unit, kind }) {
  const n = formatQuantity(qty);
  if (unit === 'each') return n;
  if (kind === 'count') return `${n} ${qty > 1 ? plural(unit) : unit}`;
  if (unit === 'cup' && qty > 1) return `${n} cups`;
  return `${n} ${unit}`;
}

function plural(word) {
  if (word === 'large' || word === 'medium' || word === 'small') return word;
  if (/(ch|sh|s|x)$/.test(word)) return word + 'es';
  return word + 's';
}
