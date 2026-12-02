// Works out the second unit for every ingredient and refuses numbers that don't add up.
import {
  parseAmount, toMillilitres, toGrams, roundMetric, formatAmount, fahrenheitToCelsius,
} from './units.js';

// A stated metric amount may be off from the computed one by this ratio before
// the build fails. Real densities vary (scooped vs spooned flour is about 15%),
// so this catches wrong numbers, not rounding.
export const TOLERANCE = 1.2;
// A stated oven temperature may be this far from the exact conversion.
export const OVEN_TOLERANCE_C = 5;

// Returns { source, metric, approx, grams, millilitres } for one ingredient line,
// or throws if the line can't be computed.
export function computeLine(line, foods, system = 'us') {
  const food = foods[line.food];
  if (!food) throw new Error(`${line.id}: no food "${line.food}" in data/densities.json`);
  const source = parseAmount(line.amount);
  let grams = null;
  let millilitres = null;
  let approx = false;

  if (source.kind === 'volume') {
    millilitres = toMillilitres(source, system);
    if (food.gPerMl) grams = millilitres * food.gPerMl;
  } else if (source.kind === 'mass') {
    grams = toGrams(source);
    if (food.gPerMl) millilitres = grams / food.gPerMl;
  } else {
    const count = food.counts?.[source.unit];
    if (!count) throw new Error(`${line.id}: "${food.name}" has no weight for one "${source.unit}"`);
    if (count.grams != null) {
      grams = source.qty * count.grams;
      approx = true;
    }
  }

  let metric = null;
  if (food.display === 'ml') {
    if (millilitres == null) throw new Error(`${line.id}: "${line.amount}" of ${food.name} can't be turned into millilitres`);
    metric = { value: millilitres, unit: 'mL' };
  } else if (grams != null) {
    metric = { value: grams, unit: 'g' };
  } else if (food.display === 'g') {
    throw new Error(`${line.id}: no density for ${food.name}, so "${line.amount}" can't be weighed`);
  }
  return { source, metric, approx, grams, millilitres };
}

// Same quantity, expressed in the unit the recipe stated, so the two can be compared.
function computedIn(unit, computed, food) {
  if (unit === 'g' || unit === 'kg') {
    const g = computed.grams ?? (computed.millilitres != null && food.gPerMl ? computed.millilitres * food.gPerMl : null);
    return g == null ? null : g / (unit === 'kg' ? 1000 : 1);
  }
  if (unit === 'mL' || unit === 'L') {
    const ml = computed.millilitres ?? (computed.grams != null && food.gPerMl ? computed.grams / food.gPerMl : null);
    return ml == null ? null : ml / (unit === 'L' ? 1000 : 1);
  }
  return null;
}

// Checks one line. Returns { line, computed, display, errors[] }.
export function checkLine(line, foods, system = 'us') {
  const errors = [];
  let computed;
  try {
    computed = computeLine(line, foods, system);
  } catch (err) {
    return { line, computed: null, display: null, errors: [{ kind: 'unreadable', id: line.id, message: err.message }] };
  }
  const food = foods[line.food];
  let shown = computed.metric ? { value: roundMetric(computed.metric.value, computed.metric.unit), unit: computed.metric.unit } : null;

  if (line.metric != null) {
    const stated = parseAmount(line.metric);
    const expected = computedIn(stated.unit, computed, food);
    if (expected == null) {
      errors.push({ kind: 'unreadable', id: line.id, message: `${line.id}: can't compare "${line.metric}" with "${line.amount}"` });
    } else {
      const ratio = stated.qty / expected;
      if (ratio > TOLERANCE || ratio < 1 / TOLERANCE) {
        const pretty = `${roundMetric(expected, stated.unit)} ${stated.unit}`;
        const how = ratio > 1 ? `${round2(ratio)}× too much` : `${round2(1 / ratio)}× too little`;
        errors.push({
          kind: 'amount', id: line.id, ratio,
          message: `${line.name}: ${line.amount} is about ${pretty}, but the recipe says ${line.metric} (${how})`,
        });
      } else {
        shown = { value: stated.qty, unit: stated.unit };
      }
    }
  }

  const display = {
    source: formatAmount(computed.source),
    metric: shown ? `${shown.value} ${shown.unit}` : null,
    approx: computed.approx,
  };
  return { line, computed, display, errors };
}

// oven: { f: 350, c?: 175 }. Returns { f, c, errors[] } with c filled in if missing.
export function checkOven(oven) {
  if (!oven) return { f: null, c: null, errors: [] };
  const exact = fahrenheitToCelsius(oven.f);
  const errors = [];
  if (oven.c != null) {
    const off = oven.c - exact;
    if (Math.abs(off) > OVEN_TOLERANCE_C) {
      errors.push({
        kind: 'oven', off,
        message: `${oven.f}°F is ${Math.round(exact)}°C, but the recipe says ${oven.c}°C (${round1(Math.abs(off))}°C ${off < 0 ? 'low' : 'high'})`,
      });
    }
  }
  // Ovens are set in steps of 5 (°C) on most dials.
  const c = oven.c != null && errors.length === 0 ? oven.c : Math.round(exact / 5) * 5;
  return { f: oven.f, c, errors };
}

const round1 = (x) => Math.round(x * 10) / 10;
const round2 = (x) => Math.round(x * 100) / 100;
