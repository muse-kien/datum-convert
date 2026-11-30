// datum-convert tests — run with: node test.mjs  (Node 24, no dependencies)
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { CATEGORIES, CATEGORY_IDS, convertUnit, convertToAllInCategory, formatQuantity, getFormulaLabel, pushHistory } = require('./logic.js');

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  ok  ${name}`);
  } catch (err) {
    failed++;
    console.log(`  FAIL  ${name}\n        ${err.message}`);
  }
}

function eq(actual, expected, msg = '') {
  if (actual !== expected) {
    throw new Error(`expected ${expected}, got ${actual} ${msg}`);
  }
}

function approx(actual, expected, tol, msg = '') {
  if (Math.abs(actual - expected) > tol) {
    throw new Error(`expected ${expected} ± ${tol}, got ${actual} ${msg}`);
  }
}

function throws(fn, msg = '') {
  let threw = false;
  try {
    fn();
  } catch {
    threw = true;
  }
  if (!threw) throw new Error(`expected a throw ${msg}`);
}

console.log('datum-convert — logic tests');

// --- Acceptance 1: temperature round-trip within 1e-9 ---
test('acceptance: 0 °C = 32 °F = 273.15 K', () => {
  approx(convertUnit(0, 'C', 'F', 'temperature'), 32, 1e-9);
  approx(convertUnit(0, 'C', 'K', 'temperature'), 273.15, 1e-9);
  approx(convertUnit(32, 'F', 'C', 'temperature'), 0, 1e-9);
  approx(convertUnit(273.15, 'K', 'C', 'temperature'), 0, 1e-9);
});
test('acceptance: -40 °C = -40 °F (round-trip)', () => {
  approx(convertUnit(-40, 'C', 'F', 'temperature'), -40, 1e-9);
  approx(convertUnit(-40, 'F', 'C', 'temperature'), -40, 1e-9);
  approx(convertUnit(100, 'C', 'F', 'temperature'), 212, 1e-9);
  approx(convertUnit(212, 'F', 'C', 'temperature'), 100, 1e-9);
});
test('temperature: K -> F and F -> K round-trip', () => {
  approx(convertUnit(0, 'K', 'F', 'temperature'), -459.67, 1e-9);
  approx(convertUnit(-459.67, 'F', 'K', 'temperature'), 0, 1e-9);
});

// --- Acceptance 2: SI vs IEC data storage, swap consistency ---
test('acceptance: 1 KB = 1000 B but 1 KiB = 1024 B', () => {
  eq(convertUnit(1, 'KB', 'B', 'data'), 1000);
  eq(convertUnit(1, 'KiB', 'B', 'data'), 1024);
  eq(convertUnit(1, 'MB', 'B', 'data'), 1e6);
  eq(convertUnit(1, 'MiB', 'B', 'data'), 1024 ** 2);
  eq(convertUnit(1024, 'B', 'KiB', 'data'), 1);
  eq(convertUnit(1000, 'B', 'KB', 'data'), 1);
});
test('acceptance: swapping source/target preserves consistency', () => {
  const there = convertUnit(2.5, 'GiB', 'MB', 'data');
  const back = convertUnit(there, 'MB', 'GiB', 'data');
  approx(back, 2.5, 1e-9);
  const t2 = convertUnit(7, 'mi', 'km', 'length');
  approx(convertUnit(t2, 'km', 'mi', 'length'), 7, 1e-9);
});

// --- Acceptance 3: non-numeric input is rejected, never NaN ---
test('acceptance: non-finite input throws (UI shows inline validation, no NaN)', () => {
  throws(() => convertUnit(NaN, 'm', 'km', 'length'));
  throws(() => convertUnit(Infinity, 'm', 'km', 'length'));
  throws(() => convertUnit('12', 'm', 'km', 'length'));
  throws(() => convertToAllInCategory(NaN, 'm', 'length'));
});
test('convertToAllInCategory never renders NaN for valid input', () => {
  for (const row of convertToAllInCategory(3, 'kg', 'mass')) {
    if (!Number.isFinite(row.value)) throw new Error(`NaN in ${row.unitId}`);
  }
});

// --- Other categories ---
test('length: exact SI/imperial factors', () => {
  eq(convertUnit(1, 'km', 'm', 'length'), 1000);
  approx(convertUnit(1, 'mi', 'm', 'length'), 1609.344, 1e-9);
  approx(convertUnit(12, 'in', 'ft', 'length'), 1, 1e-12);
  approx(convertUnit(1, 'nmi', 'km', 'length'), 1.852, 1e-12);
});
test('mass: exact factors', () => {
  eq(convertUnit(1, 'kg', 'g', 'mass'), 1000);
  approx(convertUnit(1, 'lb', 'g', 'mass'), 453.59237, 1e-9);
  approx(convertUnit(16, 'oz', 'lb', 'mass'), 1, 1e-12);
});
test('speed: m/s, km/h, mph, knots', () => {
  approx(convertUnit(10, 'm/s', 'km/h', 'speed'), 36, 1e-9);
  approx(convertUnit(60, 'mph', 'km/h', 'speed'), 96.56064, 1e-9);
  approx(convertUnit(1, 'kn', 'km/h', 'speed'), 1.852, 1e-9);
});
test('time: ms/s/min/h/day/week', () => {
  eq(convertUnit(1, 'day', 'h', 'time'), 24);
  eq(convertUnit(1, 'week', 'day', 'time'), 7);
  eq(convertUnit(90, 'min', 'h', 'time'), 1.5);
  eq(convertUnit(1500, 'ms', 's', 'time'), 1.5);
});
test('same unit returns the value unchanged', () => {
  eq(convertUnit(42, 'm', 'm', 'length'), 42);
  eq(convertUnit(-5, 'F', 'F', 'temperature'), -5);
});

// --- Errors ---
test('cross-category / unknown unit / unknown category throw', () => {
  throws(() => convertUnit(1, 'm', 'kg', 'length'), 'unit not in category');
  throws(() => convertUnit(1, 'm', 'parsec', 'length'), 'unknown unit');
  throws(() => convertUnit(1, 'm', 'm', 'volume'), 'unknown category');
  throws(() => convertToAllInCategory(1, 'm', 'volume'));
});

// --- convertToAllInCategory ---
test('convertToAllInCategory covers every unit of the category', () => {
  for (const id of CATEGORY_IDS) {
    const rows = convertToAllInCategory(1, CATEGORIES[id].units[0].id, id);
    eq(rows.length, CATEGORIES[id].units.length, `category ${id}`);
    const self = rows.find((r) => r.unitId === CATEGORIES[id].units[0].id);
    eq(self.value, 1);
  }
});
test('convertToAllInCategory: 1 km in length table', () => {
  const rows = convertToAllInCategory(1, 'km', 'length');
  const m = rows.find((r) => r.unitId === 'm');
  eq(m.value, 1000);
  eq(m.label, 'Metre');
});

// --- formatQuantity ---
test('formatQuantity: fixed decimals, no -0 artifact', () => {
  eq(formatQuantity(1.234567, 2), '1.23');
  eq(formatQuantity(-0.00001, 4), '0.0000');
  eq(formatQuantity(-0, 4), '0.0000');
  eq(formatQuantity(0, 4), '0.0000');
  eq(formatQuantity(100, 2), '100.00');
});
test('formatQuantity: exponential for tiny and huge values', () => {
  eq(formatQuantity(0.0000005, 2), '5.00e-7');
  eq(formatQuantity(2.5e12, 2), '2.50e+12');
  eq(formatQuantity(999999999999, 2), '999999999999.00');
});
test('formatQuantity: non-finite input renders an em dash', () => {
  eq(formatQuantity(NaN), '—');
  eq(formatQuantity(Infinity), '—');
});

// --- getFormulaLabel ---
test('getFormulaLabel: exact factor strings', () => {
  eq(getFormulaLabel('km', 'm', 'length'), '1 km = 1000 m');
  eq(getFormulaLabel('KB', 'B', 'data'), '1 KB = 1000 B');
  eq(getFormulaLabel('KiB', 'B', 'data'), '1 KiB = 1024 B');
  eq(getFormulaLabel('m', 'm', 'length'), '1 m = 1 m');
});
test('getFormulaLabel: temperature equations', () => {
  eq(getFormulaLabel('C', 'F', 'temperature'), '°F = (°C × 9/5) + 32');
  eq(getFormulaLabel('F', 'C', 'temperature'), '°C = (°F − 32) × 5/9');
  eq(getFormulaLabel('C', 'K', 'temperature'), 'K = °C + 273.15');
});

// --- pushHistory ---
test('pushHistory: dedupes consecutive identical entries, caps at 10', () => {
  const e = { value: 5, fromUnit: 'km', toUnit: 'mi', category: 'length' };
  let h = [];
  h = pushHistory(h, e);
  h = pushHistory(h, e);
  eq(h.length, 1, 'consecutive duplicate dropped');
  for (let i = 0; i < 12; i++) {
    h = pushHistory(h, { value: i, fromUnit: 'm', toUnit: 'cm', category: 'length' });
  }
  eq(h.length, 10, 'capped at 10');
  eq(h[0].value, 11, 'newest first');
  const h2 = pushHistory(h, { value: 99, fromUnit: 'm', toUnit: 'cm', category: 'length' });
  eq(h2[0].value, 99);
});
test('pushHistory: non-consecutive duplicates are kept', () => {
  const a = { value: 1, fromUnit: 'm', toUnit: 'km', category: 'length' };
  const b = { value: 2, fromUnit: 'm', toUnit: 'km', category: 'length' };
  let h = pushHistory([], a);
  h = pushHistory(h, b);
  h = pushHistory(h, a);
  eq(h.length, 3);
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
