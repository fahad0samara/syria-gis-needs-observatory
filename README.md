# Syria GIS Needs Observatory

> **⚠ SYNTHETIC DEMO DATA** — every number in this project is invented for demonstration of
> method and interface. It is **not** measured, estimated, or sourced from OCHA, UN agencies,
> NGOs, or any authority, and must never be quoted, screenshotted, or reused as a real
> statistic about Syria. The disclaimer appears in the page banner, footer, methodology
> panel, data-file headers, and every exported CSV.

A portfolio demonstrator, to a humanitarian GIS / information-management standard, of how
governorate-level (Admin-1) needs severity and service-coverage gaps can be computed
transparently, mapped accessibly, and audited — using a **tile-grid cartogram** instead of
real boundaries.

**Stack:** zero-dependency vanilla HTML/CSS/ES modules, inline SVG. No build step, no CDN
scripts, no map tiles. Serve statically (`npm start`, then
http://localhost:8000) — ES modules do not load from `file://` in Chrome/Firefox.
**Fonts / network (honest trade-off):** the only network requests this page makes are to Google Fonts (`fonts.googleapis.com` stylesheet + `fonts.gstatic.com` woff2 for Inter / IBM Plex Sans Arabic / mono). That is allowed explicitly by the amended CSP in `index.html` (`style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com`); everything else is `default-src 'self'` — no API calls, no analytics, no CDN scripts. Self-hosting subset woff2 would remove even that request and is the preferred follow-up (design-system §3 option 1). If fonts fail to load, the system font stack is used.


## Architecture

```
index.html  styles.css
src/config.js    single source of truth: weights, bounds, thresholds, colours, service targets
src/data.js      14 governorate records (synthetic), frozen, disclaimer header
src/severity.js  pure logic: normalization, NSI, missing-data rule, coverage gaps, validation
src/map.js       SVG tile-grid choropleth (keyboard-operable tiles, hatch for insufficient data)
src/table.js     data table — canonical text alternative, same derived data
src/filters.js   sector/class/search/sort + URL-hash state (pure)
src/detail.js    component breakdown + service gaps panel
src/export.js    CSV with disclaimer header rows
src/main.js      wiring, keyboard navigation, live announcements, methodology rendering
tests/severity.test.js   node --test, zero dependencies
```

Map, table, legend, methodology panel, and CSV export all consume `src/config.js`, so they
can never disagree.

## Methodology

- **Tile grid:** one equal-size tile per governorate (14), positioned to approximate relative
  geography (north at top). Equal area prevents large, sparsely populated governorates from
  visually dominating and avoids implying boundary precision or territorial control.
  *Tile grid — not to scale, boundaries not shown.* Damascus is enclaved by Rif Dimashq in
  reality; tiles are adjacent by design.
- **Codes:** `SY01`–`SY14` follow the OCHA Common Operational Dataset (COD-AB) Admin-1
  concept. This demo mapping **must be verified against the current OCHA COD-AB Syria
  release** (and `codVersion` recorded) before any real-data use.
- **Needs Severity Index (NSI):** six components (food 0.25, health 0.20, WASH 0.15,
  shelter 0.15, education 0.10, displacement 0.15 — life-sustaining sectors weighted highest;
  weights are a modelling choice, not a finding). Each raw indicator is normalized against
  **fixed reference bounds** — `norm(x) = clamp((x−lo)/(hi−lo), 0, 1) × 100`, coverage
  indicators inverted — so scores stay comparable if data changes; out-of-bounds values are
  clipped and flagged in the detail panel. `NSI = Σ(wᵢ·normᵢ)/Σwᵢ` from unrounded
  normalized values, displayed to 1 decimal everywhere (a printed score can never contradict
  its class, e.g. 79.6 Severe rather than "80"); contributions are rounded by largest
  remainder so they sum exactly to the NSI and any score can be re-derived by hand.
- **Missing data (no silent imputation):** missing components are excluded and weights
  renormalized; completeness = Σ available weights. Completeness < 0.70 or fewer than 4/6
  components ⇒ NSI `null`, hatched grey tile labelled "Insufficient data", excluded from
  ranking but visible/selectable. Partial scores carry a ◐ badge. The demo dataset includes
  one insufficient-data (Quneitra) and two partial-data governorates.
- **Classes:** fixed thresholds (not quantiles): 1 Low 0–<20, 2 Moderate 20–<40, 3 High
  40–<60, 4 Severe 60–<80, 5 Extreme 80–100.
 - **Colour:** viridis sequential scale (colourblind-safe, greyscale-legible), text/fill
  pairs verified ≥4.5:1 (WCAG AA) in tests — class 3 uses dark text on `#22A884` (~5.8:1;
  white would be 3.0:1) — redundant encoding via numeric score + class label + legend;
  hatch pattern distinguishes insufficient data without colour. Known trade-off:
  filtered-out tiles dim to 35% opacity, intentionally below AA text contrast as a
  de-emphasis state; values remain in table/detail.
- **Service gaps:** `coveragePer10k = facilities/population × 10,000`,
  `gapRatio = clamp((target−coverage)/target, 0, 1)`. Targets are illustrative demo
  benchmarks, **not Sphere/WHO standards**. Gaps are a companion view and do not feed the
  NSI (service→component mapping declared in config; no double-counting). Population 0 or
  missing facilities ⇒ `—`, never NaN/Infinity.
- **Interactions:** sector focus (map, table score/class columns, legend and class filter
  all follow the focused component; detail panel is labelled as full-NSI), severity-class
  chips (dim to 35% but stay focusable), search by EN/AR name (transliteration variants and
  Arabic diacritics handled) or code (`SY 07` works), sortable table (null scores always
  last), reset, shareable URL-hash state (`#sector=wash&class=4,5`), CSV export
  (`syria-needs-observatory_SYNTHETIC-DEMO.csv`) with quoted single-field disclaimer header
  rows (skip the first two rows when parsing) and formula-injection neutralisation.
- **Validation:** NaN/non-finite components are treated as missing, never counted present;
  negative facility counts/population, non-integer grid positions and duplicate codes fail
  validation, in which case the app renders every governorate as insufficient data with a
  warning naming the problem — invalid values are never rendered.
- **Accessibility (WCAG 2.2 AA target):** full keyboard operation (Tab in reading order,
  Enter/Space select, arrow keys move spatially, Esc closes detail and returns focus),
  visible focus preserved across selection/sort re-renders, accessible tile names
  ("Idlib, SY07, severity 82.5, class 5 Extreme"),
  `aria-live` announcements, real `<table>` alternative, Arabic names `lang="ar" dir="rtl"`,
  `prefers-reduced-motion` respected, usable at 320px, `<noscript>` static table.

## Tests

```bash
node --test "tests/*.test.js"   # zero dependencies
```

Covers weights summing to 1.0, threshold contiguity, normalization bounds/clipping/inversion,
hand-computed NSI, renormalization and the null path incl. boundary values (0.70 / 4
components), coverage-gap edge cases, data validation (duplicate codes/grid cells,
out-of-range), all 14 codes with EN+AR names, search, null-last sorting, hash round-trip,
CSV disclaimer/row count/null handling, plus critic-round-1 regressions: AA contrast for
every text/fill pair, 1-decimal score/class consistency at boundaries, NaN/negative
validation and insufficient-data fallback, sector focus in the table, contributions
summing exactly to NSI, quoted CSV disclaimer rows, and focus-preservation wiring.

## Limitations

- Synthetic data only; demo bounds, weights, and benchmarks — no operational use.
- Governorates weighted equally regardless of population; no population-weighted roll-up.
- No sub-governorate variation, time series, uncertainty intervals, or live data pipeline.
- Index sensitivity to weight choices is inherent; treat rankings as illustrative.
- **Adapting to real data:** replace `src/data.js`, verify the COD-AB version and record
  `codVersion`, cite sources per indicator, and re-validate bounds/weights/thresholds with
  sector leads.

## Licence

MIT — see [LICENSE](LICENSE).
