// datum-convert UI — wires the converter card, live table and history
// to the pure logic in logic.js. All conversion math lives in logic.js.
import {
  CATEGORIES,
  CATEGORY_IDS,
  convertUnit,
  convertToAllInCategory,
  formatQuantity,
  getFormulaLabel,
  pushHistory,
} from './logic.js';

const HISTORY_KEY = 'datum-convert:history:v1';

const tabsEl = document.getElementById('tabs');
const searchEl = document.getElementById('search');
const valueEl = document.getElementById('source-value');
const valueErrorEl = document.getElementById('value-error');
const fromEl = document.getElementById('source-unit');
const toEl = document.getElementById('target-unit');
const swapBtn = document.getElementById('swap');
const resultEl = document.getElementById('result');
const formulaEl = document.getElementById('formula');
const copiedEl = document.getElementById('copied');
const tableTitleEl = document.getElementById('table-title');
const tableBodyEl = document.getElementById('table-body');
const precisionEl = document.getElementById('precision');
const historyEl = document.getElementById('history');
const historyEmptyEl = document.getElementById('history-empty');

let category = 'length';
let filter = '';
let history = loadHistory();

function loadHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveHistory() {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  } catch {
    // storage unavailable (private mode) — history just stays in memory
  }
}

function decimals() {
  return Number(precisionEl.value);
}

function parseValue() {
  const raw = valueEl.value.trim();
  if (raw === '') return { ok: false, value: NaN };
  const value = Number(raw);
  return Number.isFinite(value) ? { ok: true, value } : { ok: false, value: NaN };
}

function renderTabs() {
  tabsEl.innerHTML = '';
  for (const id of CATEGORY_IDS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tab';
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', String(id === category));
    btn.textContent = CATEGORIES[id].label;
    btn.addEventListener('click', () => {
      category = id;
      fillUnitSelects();
      render();
    });
    tabsEl.appendChild(btn);
  }
}

function unitOptions() {
  const q = filter.trim().toLowerCase();
  return CATEGORIES[category].units.filter(
    (u) => !q || u.label.toLowerCase().includes(q) || u.symbol.toLowerCase().includes(q) || u.id.toLowerCase().includes(q),
  );
}

function fillUnitSelects() {
  const units = unitOptions();
  const keepFrom = fromEl.value;
  const keepTo = toEl.value;
  for (const select of [fromEl, toEl]) {
    select.innerHTML = '';
    for (const u of units) {
      const opt = document.createElement('option');
      opt.value = u.id;
      opt.textContent = `${u.label} (${u.symbol})`;
      select.appendChild(opt);
    }
  }
  // Sensible defaults per category; preserve the user's picks when possible.
  const ids = units.map((u) => u.id);
  fromEl.value = ids.includes(keepFrom) ? keepFrom : ids[0];
  toEl.value = ids.includes(keepTo) && keepTo !== fromEl.value ? keepTo : ids[1] ?? ids[0];
}

function renderTable(value) {
  tableTitleEl.textContent = `All units in ${CATEGORIES[category].label.toLowerCase()}`;
  tableBodyEl.innerHTML = '';
  const units = unitOptions();
  if (value === null) {
    for (const u of units) {
      const tr = document.createElement('tr');
      tr.innerHTML = `<td>${u.label}</td><td>${u.symbol}</td><td class="num">—</td><td class="num">—</td>`;
      tableBodyEl.appendChild(tr);
    }
    return;
  }
  const rows = convertToAllInCategory(value, fromEl.value, category);
  const byId = new Map(rows.map((r) => [r.unitId, r]));
  for (const u of units) {
    const row = byId.get(u.id);
    const tr = document.createElement('tr');
    if (u.id === fromEl.value) tr.classList.add('is-source');
    const factor = CATEGORIES[category].affine ? '—' : formatQuantity(u.factor, decimals());
    tr.innerHTML =
      `<td>${u.label}</td><td>${u.symbol}</td>` +
      `<td class="num">${formatQuantity(row.value, decimals())}</td>` +
      `<td class="num">${factor}</td>`;
    tableBodyEl.appendChild(tr);
  }
}

function renderHistory() {
  historyEl.innerHTML = '';
  historyEmptyEl.hidden = history.length > 0;
  for (const entry of history) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'history-chip';
    chip.textContent = `${entry.value} ${entry.fromUnit} → ${entry.toUnit}`;
    chip.title = `${CATEGORIES[entry.category]?.label ?? entry.category}: ${entry.value} ${entry.fromUnit} = ${formatQuantity(entry.result, 4)} ${entry.toUnit}`;
    chip.addEventListener('click', () => {
      category = entry.category;
      fillUnitSelects();
      valueEl.value = String(entry.value);
      fromEl.value = entry.fromUnit;
      toEl.value = entry.toUnit;
      render();
      valueEl.focus();
    });
    historyEl.appendChild(chip);
  }
}

function recordHistory(value, result) {
  history = pushHistory(history, {
    value,
    fromUnit: fromEl.value,
    toUnit: toEl.value,
    category,
    result,
  });
  saveHistory();
  renderHistory();
}

function render() {
  renderTabs();
  const parsed = parseValue();
  valueErrorEl.hidden = parsed.ok;
  valueEl.setAttribute('aria-invalid', String(!parsed.ok));
  if (!parsed.ok) {
    resultEl.textContent = '—';
    formulaEl.textContent = 'Enter a valid number to convert.';
    renderTable(null);
    return;
  }
  const value = parsed.value;
  const result = convertUnit(value, fromEl.value, toEl.value, category);
  resultEl.textContent = `${formatQuantity(result, decimals())} ${toEl.value}`;
  formulaEl.textContent = getFormulaLabel(fromEl.value, toEl.value, category);
  renderTable(value);
}

let historyRecordedFor = null;
let historyTimer = null;
function scheduleHistoryRecord() {
  clearTimeout(historyTimer);
  historyTimer = setTimeout(() => {
    const parsed = parseValue();
    if (!parsed.ok) return;
    const result = convertUnit(parsed.value, fromEl.value, toEl.value, category);
    const key = `${parsed.value}|${fromEl.value}|${toEl.value}|${category}`;
    if (historyRecordedFor !== key) {
      recordHistory(parsed.value, result);
      historyRecordedFor = key;
    }
  }, 600);
}
valueEl.addEventListener('input', () => {
  render();
  historyRecordedFor = null;
  scheduleHistoryRecord();
});
fromEl.addEventListener('change', () => { render(); scheduleHistoryRecord(); });
toEl.addEventListener('change', () => { render(); scheduleHistoryRecord(); });
precisionEl.addEventListener('change', render);
searchEl.addEventListener('input', () => {
  filter = searchEl.value;
  fillUnitSelects();
  render();
});
swapBtn.addEventListener('click', () => {
  const tmp = fromEl.value;
  fromEl.value = toEl.value;
  toEl.value = tmp;
  render();
});
document.addEventListener('keydown', (event) => {
  if (event.altKey && (event.key === 's' || event.key === 'S')) {
    event.preventDefault();
    swapBtn.click();
  }
});
resultEl.addEventListener('click', async () => {
  const parsed = parseValue();
  if (!parsed.ok) return;
  const result = convertUnit(parsed.value, fromEl.value, toEl.value, category);
  const text = `${formatQuantity(result, decimals())} ${toEl.value}`;
  try {
    await navigator.clipboard.writeText(text);
    copiedEl.hidden = false;
    setTimeout(() => { copiedEl.hidden = true; }, 1600);
  } catch {
    // clipboard unavailable — select the text instead
    const range = document.createRange();
    range.selectNodeContents(resultEl);
    const sel = getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  }
  const key = `${parsed.value}|${fromEl.value}|${toEl.value}|${category}`;
  if (historyRecordedFor !== key) {
    recordHistory(parsed.value, result);
    historyRecordedFor = key;
  }
});

// Init
fillUnitSelects();
render();
renderHistory();
