# datum-convert

Precision offline unit converter suite — length, mass, temperature, data storage (SI/IEC), speed, and time, with a live multi-unit readout.

## Features

- **Six categories** — Length, Mass, Temperature, Data Storage (SI *and* IEC), Speed, Time — with instant category tabs and a keyboard search filter.
- **Primary conversion card** — source input, one-click unit swap (`Alt+S`), precision selector (2, 4, or 6 decimals), click-to-copy formatted output.
- **Live reference table** — every unit in the category updates as you type.
- **Formula transparency** — the exact conversion factor or affine equation is shown for every pair (e.g. `°F = (°C × 9/5) + 32`).
- **Recent conversions** — the last 10 conversions are kept in `localStorage` as a one-click recall strip.
- **Fully offline** — no network, no dependencies, no data leaves your browser.

## Run

Open `index.html` in any modern browser, or serve the folder:

```sh
python3 -m http.server 8000
# then open http://localhost:8000
```

## Test

```sh
node test.mjs
```

22 tests, no dependencies. They cover the three spec acceptance cases:

1. Temperature round-trips within `1e-9` (`0 °C = 32 °F = 273.15 K`; `-40 °C = -40 °F`).
2. SI vs IEC data storage (`1 KB = 1000 B`, `1 KiB = 1024 B`) and swap consistency.
3. Non-numeric input is rejected by the logic (the UI shows an inline validation state, never `NaN`).

## Files

| File | What it is |
| --- | --- |
| `logic.js` | Pure conversion logic (ESM): `convertUnit`, `convertToAllInCategory`, `formatQuantity`, `getFormulaLabel`, `pushHistory`, plus the unit tables. |
| `app.js` | UI wiring — tabs, selects, swap, live table, history strip, clipboard. |
| `index.html` | Page structure: PageHeader → ControlBar → converter card → DataTable → history. |
| `styles.css` | Astryx styling — Swiss technical reference sheet tokens; the iridescent accent appears only on the active tab indicator and the primary output frame. |
| `test.mjs` | Node tests for `logic.js`. |

## Math notes

- Linear categories convert through a canonical SI base unit (metre, kilogram, byte, m/s, second) with exact defined factors (e.g. `1 in = 0.0254 m`, `1 lb = 0.45359237 kg`).
- Temperature uses the affine transforms; `0 K = -273.15 °C`.
- Data storage keeps SI decimal (`KB = 1000 B`) and IEC binary (`KiB = 1024 B`) strictly separate.
- `formatQuantity` never emits `-0` and switches to clean exponential notation below `1e-6` or at/above `1e12`.

## License

MIT — see `LICENSE`.
