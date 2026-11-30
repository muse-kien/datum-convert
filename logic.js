/* datum-convert — pure logic. Shared by the browser UI (classic script, exposes window.DatumConvert) and the Node tests (CommonJS require). No dependencies. */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.DatumConvert = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

// datum-convert — pure conversion logic (ESM, no DOM, no storage).
// All factors are exact where the SI definitions are exact; temperature
// uses the affine transforms C <-> F <-> K. Usable in Node and the browser.

const CATEGORIES = {
  length: {
    label: 'Length',
    base: 'm',
    units: [
      { id: 'mm', label: 'Millimetre', symbol: 'mm', factor: 0.001 },
      { id: 'cm', label: 'Centimetre', symbol: 'cm', factor: 0.01 },
      { id: 'm', label: 'Metre', symbol: 'm', factor: 1 },
      { id: 'km', label: 'Kilometre', symbol: 'km', factor: 1000 },
      { id: 'in', label: 'Inch', symbol: 'in', factor: 0.0254 },
      { id: 'ft', label: 'Foot', symbol: 'ft', factor: 0.3048 },
      { id: 'yd', label: 'Yard', symbol: 'yd', factor: 0.9144 },
      { id: 'mi', label: 'Mile', symbol: 'mi', factor: 1609.344 },
      { id: 'nmi', label: 'Nautical mile', symbol: 'nmi', factor: 1852 },
    ],
  },
  mass: {
    label: 'Mass',
    base: 'kg',
    units: [
      { id: 'mg', label: 'Milligram', symbol: 'mg', factor: 0.000001 },
      { id: 'g', label: 'Gram', symbol: 'g', factor: 0.001 },
      { id: 'kg', label: 'Kilogram', symbol: 'kg', factor: 1 },
      { id: 't', label: 'Tonne', symbol: 't', factor: 1000 },
      { id: 'oz', label: 'Ounce', symbol: 'oz', factor: 0.028349523125 },
      { id: 'lb', label: 'Pound', symbol: 'lb', factor: 0.45359237 },
      { id: 'st', label: 'Stone', symbol: 'st', factor: 6.35029318 },
    ],
  },
  temperature: {
    label: 'Temperature',
    base: 'C',
    affine: true,
    units: [
      { id: 'C', label: 'Celsius', symbol: '°C' },
      { id: 'F', label: 'Fahrenheit', symbol: '°F' },
      { id: 'K', label: 'Kelvin', symbol: 'K' },
    ],
  },
  data: {
    label: 'Data Storage',
    base: 'B',
    units: [
      { id: 'B', label: 'Byte', symbol: 'B', factor: 1 },
      { id: 'KB', label: 'Kilobyte (SI)', symbol: 'KB', factor: 1000 },
      { id: 'MB', label: 'Megabyte (SI)', symbol: 'MB', factor: 1e6 },
      { id: 'GB', label: 'Gigabyte (SI)', symbol: 'GB', factor: 1e9 },
      { id: 'TB', label: 'Terabyte (SI)', symbol: 'TB', factor: 1e12 },
      { id: 'KiB', label: 'Kibibyte (IEC)', symbol: 'KiB', factor: 1024 },
      { id: 'MiB', label: 'Mebibyte (IEC)', symbol: 'MiB', factor: 1024 ** 2 },
      { id: 'GiB', label: 'Gibibyte (IEC)', symbol: 'GiB', factor: 1024 ** 3 },
      { id: 'TiB', label: 'Tebibyte (IEC)', symbol: 'TiB', factor: 1024 ** 4 },
    ],
  },
  speed: {
    label: 'Speed',
    base: 'm/s',
    units: [
      { id: 'm/s', label: 'Metres per second', symbol: 'm/s', factor: 1 },
      { id: 'km/h', label: 'Kilometres per hour', symbol: 'km/h', factor: 1 / 3.6 },
      { id: 'mph', label: 'Miles per hour', symbol: 'mph', factor: 0.44704 },
      { id: 'kn', label: 'Knot', symbol: 'kn', factor: 1852 / 3600 },
      { id: 'ft/s', label: 'Feet per second', symbol: 'ft/s', factor: 0.3048 },
    ],
  },
  time: {
    label: 'Time',
    base: 's',
    units: [
      { id: 'ms', label: 'Millisecond', symbol: 'ms', factor: 0.001 },
      { id: 's', label: 'Second', symbol: 's', factor: 1 },
      { id: 'min', label: 'Minute', symbol: 'min', factor: 60 },
      { id: 'h', label: 'Hour', symbol: 'h', factor: 3600 },
      { id: 'day', label: 'Day', symbol: 'day', factor: 86400 },
      { id: 'week', label: 'Week', symbol: 'week', factor: 604800 },
    ],
  },
};

const CATEGORY_IDS = Object.keys(CATEGORIES);

function findUnit(category, unitId) {
  const cat = CATEGORIES[category];
  if (!cat) throw new Error(`Unknown category: ${category}`);
  const unit = cat.units.find((u) => u.id === unitId);
  if (!unit) throw new Error(`Unit ${unitId} is not in category ${category}`);
  return unit;
}

function assertFiniteNumber(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error('Value must be a finite number');
  }
}

function toCelsius(value, from) {
  if (from === 'C') return value;
  if (from === 'F') return ((value - 32) * 5) / 9;
  if (from === 'K') return value - 273.15;
  throw new Error(`Unknown temperature unit: ${from}`);
}

function fromCelsius(celsius, to) {
  if (to === 'C') return celsius;
  if (to === 'F') return (celsius * 9) / 5 + 32;
  if (to === 'K') return celsius + 273.15;
  throw new Error(`Unknown temperature unit: ${to}`);
}

/**
 * Convert a value from one unit to another inside the same category.
 * Linear categories go through the canonical SI base unit; temperature
 * uses the affine C <-> F <-> K transforms. Throws on cross-category
 * mismatch, unknown units, or non-finite input.
 */
function convertUnit(value, fromUnit, toUnit, category) {
  assertFiniteNumber(value);
  const cat = CATEGORIES[category];
  if (!cat) throw new Error(`Unknown category: ${category}`);
  findUnit(category, fromUnit);
  findUnit(category, toUnit);
  if (fromUnit === toUnit) return value;
  if (cat.affine) return fromCelsius(toCelsius(value, fromUnit), toUnit);
  const from = findUnit(category, fromUnit);
  const to = findUnit(category, toUnit);
  return (value * from.factor) / to.factor;
}

/** Convert a value into every unit of its category, live reference table. */
function convertToAllInCategory(value, fromUnit, category) {
  assertFiniteNumber(value);
  const cat = CATEGORIES[category];
  if (!cat) throw new Error(`Unknown category: ${category}`);
  findUnit(category, fromUnit);
  return cat.units.map((unit) => ({
    unitId: unit.id,
    label: unit.label,
    symbol: unit.symbol,
    value: convertUnit(value, fromUnit, unit.id, category),
  }));
}

function formatFactor(factor) {
  if (Number.isInteger(factor)) return String(factor);
  const text = factor.toPrecision(12).replace(/\.?0+$/, '');
  return text;
}

/** Human-readable exact factor or temperature equation for a pair. */
function getFormulaLabel(fromUnit, toUnit, category) {
  const cat = CATEGORIES[category];
  if (!cat) throw new Error(`Unknown category: ${category}`);
  const from = findUnit(category, fromUnit);
  const to = findUnit(category, toUnit);
  if (fromUnit === toUnit) return `1 ${from.symbol} = 1 ${to.symbol}`;
  if (cat.affine) {
    if (fromUnit === 'C' && toUnit === 'F') return '°F = (°C × 9/5) + 32';
    if (fromUnit === 'F' && toUnit === 'C') return '°C = (°F − 32) × 5/9';
    if (fromUnit === 'C' && toUnit === 'K') return 'K = °C + 273.15';
    if (fromUnit === 'K' && toUnit === 'C') return '°C = K − 273.15';
    if (fromUnit === 'F' && toUnit === 'K') return 'K = (°F − 32) × 5/9 + 273.15';
    if (fromUnit === 'K' && toUnit === 'F') return '°F = (K − 273.15) × 9/5 + 32';
  }
  const ratio = from.factor / to.factor;
  return `1 ${from.symbol} = ${formatFactor(ratio)} ${to.symbol}`;
}

/**
 * Format a quantity: fixed decimals, no "-0" artifacts, clean exponential
 * notation for |v| < 1e-6 (non-zero) or |v| >= 1e12.
 */
function formatQuantity(value, decimals = 4) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  if (value === 0) return (0).toFixed(decimals);
  const abs = Math.abs(value);
  if (abs < 1e-6 || abs >= 1e12) {
    return value.toExponential(decimals);
  }
  const fixed = value.toFixed(decimals);
  return fixed === `-${(0).toFixed(decimals)}` ? (0).toFixed(decimals) : fixed;
}

/** Append a conversion to history: dedupe consecutive identical entries, cap at maxItems. */
function pushHistory(history, entry, maxItems = 10) {
  const list = Array.isArray(history) ? [...history] : [];
  const last = list[0];
  const same =
    last &&
    last.value === entry.value &&
    last.fromUnit === entry.fromUnit &&
    last.toUnit === entry.toUnit &&
    last.category === entry.category;
  if (!same) list.unshift({ ...entry });
  return list.slice(0, maxItems);
}

  return { CATEGORIES, CATEGORY_IDS, convertUnit, convertToAllInCategory, getFormulaLabel, formatQuantity, pushHistory };
});
