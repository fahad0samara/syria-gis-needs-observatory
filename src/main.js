// Wiring: state, hash sync, keyboard navigation, live announcements.
// SYNTHETIC DEMO DATA — see banner/methodology.
import { GOVERNORATES } from "./data.js";
import { computeAll, validateData, classLabel, insufficientRecords } from "./severity.js";
import { COMPONENTS, THRESHOLDS, SERVICES, COD_NOTE } from "./config.js";
import { parseHash, serializeHash, matchesSearch, isDimmed, activeScore, DEFAULT_STATE } from "./filters.js";
import { renderMap, renderLegend, esc } from "./map.js";
import { renderTable } from "./table.js";
import { renderDetail } from "./detail.js";
import { downloadCSV } from "./export.js";

let records;
let dataWarning = null;
try {
  validateData(GOVERNORATES);
  records = computeAll(GOVERNORATES);
} catch (err) {
  // Never render invalid data: fall back to insufficient-data rendering
  // for every governorate and surface a warning naming the problem.
  console.error(err);
  dataWarning = `Data validation failed (${err.message}). All governorates are shown as insufficient data; no invalid values are displayed.`;
  records = insufficientRecords(GOVERNORATES);
}
let state = parseHash(location.hash);
let selectedCode = null;
let sort = { field: "nsi", dir: -1 };
const $ = (id) => document.getElementById(id);

const sectorLabel = () => state.sector === "all"
  ? "Needs Severity Index (all sectors)"
  : `${COMPONENTS.find((c) => c.key === state.sector).label} (normalized)`;

function announce(msg) { $("live").textContent = msg; }

// Re-rendering via innerHTML replaces DOM nodes; capture which control had
// keyboard focus (tile / table row button / sort button) and restore it to
// the equivalent new node so focus never falls back to <body>.
function captureFocus() {
  const el = document.activeElement;
  if (!el || el === document.body) return null;
  const tile = el.closest?.(".tile[data-code]");
  if (tile) return { kind: "tile", code: tile.dataset.code };
  const rowBtn = el.closest?.(".row-select[data-code]");
  if (rowBtn) return { kind: "row", code: rowBtn.dataset.code };
  const sortBtn = el.closest?.("[data-sort]");
  if (sortBtn) return { kind: "sort", field: sortBtn.dataset.sort };
  return null;
}
function restoreFocus(focus) {
  if (!focus) return;
  const selector = focus.kind === "tile" ? `.tile[data-code="${focus.code}"]`
    : focus.kind === "row" ? `.row-select[data-code="${focus.code}"]`
    : `[data-sort="${focus.field}"]`;
  document.querySelector(selector)?.focus();
}

// B3 rail: computed KPIs + full ranking for the active sector, so the
// 340px rail carries data, not only controls. Insufficient data ranks
// last and is labelled, never silently dropped. Synthetic throughout.
function renderRail() {
  const scored = records.filter((r) => activeScore(r, state.sector) !== null);
  const mean = scored.length
    ? scored.reduce((s, r) => s + activeScore(r, state.sector), 0) / scored.length : null;
  const severe = scored.filter((r) => activeScore(r, state.sector) >= 60).length;
  const insufficient = records.length - scored.length;
  const partial = records.filter((r) => r.partial).length;
  const kpi = (label, value, note) =>
    `<div class="rail-kpi"><span class="kpi-label">${label}</span>` +
    `<strong class="rail-kpi-figure">${value}</strong><span class="kpi-note">${note}</span></div>`;
  $("rail-kpis").innerHTML =
    kpi("Mean score", mean === null ? "—" : mean.toFixed(1), `of ${scored.length} scored · synthetic`) +
    kpi("Severe + extreme", severe, "score \u2265 60 · synthetic") +
    kpi("Insufficient data", insufficient, "excluded from mean/rank") +
    kpi("Partial data", partial, "◐ renormalized weights");
  const ranked = [...records].sort((a, b) => {
    const av = activeScore(a, state.sector), bv = activeScore(b, state.sector);
    if (av === null && bv === null) return a.code.localeCompare(b.code);
    if (av === null) return 1;
    if (bv === null) return -1;
    return bv - av || a.code.localeCompare(b.code);
  });
  $("ranking").innerHTML = ranked.map((r, i) => {
    const score = activeScore(r, state.sector);
    const cls = score === null ? null : score < 20 ? 1 : score < 40 ? 2 : score < 60 ? 3 : score < 80 ? 4 : 5;
    return `<li><button type="button" class="rank-row${isDimmed(r, state) ? " rank-dim" : ""}" ` +
      `data-rank-code="${r.code}"${r.code === selectedCode ? ' aria-current="true"' : ""} ` +
      `aria-label="Rank ${i + 1}: ${esc(r.nameEn)}, ${score === null ? "insufficient data" : `score ${score.toFixed(1)}, class ${cls} ${classLabel(cls)}`}. Open detail.">` +
      `<span class="rank-n">${i + 1}</span><span class="rank-name">${esc(r.nameEn)} ` +
      `<span class="rank-code">${r.code}</span></span>` +
      `<span class="rank-score">${score === null ? "—" : score.toFixed(1)}</span>` +
      `<span class="rank-class">${cls === null ? "Insufficient" : `${cls} ${classLabel(cls)}`}</span></button></li>`;
  }).join("");
}

// B3 timeline strip: synthetic illustrative months. The governorate data
// is a single synthetic snapshot, NOT a time series — the strip shows an
// invented monthly mean around the current synthetic mean, labelled as
// such, so the HUD element never implies real trend data.
const TIMELINE_MONTHS = ["Jul 2025", "Aug 2025", "Sep 2025", "Oct 2025", "Nov 2025", "Dec 2025"];
const TIMELINE_OFFSETS = [-3.2, -2.1, -0.8, 0.6, 1.4, 0];
function renderTimeline() {
  const scored = records.filter((r) => activeScore(r, state.sector) !== null);
  const mean = scored.length
    ? scored.reduce((s, r) => s + activeScore(r, state.sector), 0) / scored.length : null;
  if (mean === null) { $("timeline").innerHTML = ""; return; }
  const values = TIMELINE_OFFSETS.map((o) => Math.max(0, Math.min(100, mean + o)));
  const bars = values.map((v, i) =>
    `<div class="tl-col"><span class="tl-value">${v.toFixed(1)}</span>` +
    `<span class="tl-track"><span class="tl-bar" style="height:${Math.round(v)}%"></span></span>` +
    `<span class="tl-month">${TIMELINE_MONTHS[i]}</span></div>`).join("");
  $("timeline").innerHTML =
    `<h3 class="tl-h">Timeline — synthetic monthly mean (illustrative)</h3>` +
    `<div class="tl-strip" role="img" aria-label="Synthetic illustrative monthly mean score, ` +
    `${TIMELINE_MONTHS.map((m, i) => `${m} ${values[i].toFixed(1)}`).join(", ")}. Invented trend, not measured data.">${bars}</div>` +
    `<p class="note">Synthetic illustrative months around the current synthetic mean (${mean.toFixed(1)}). ` +
    `The governorate dataset is a single invented snapshot, not a time series — do not read this as a real trend.</p>`;
}

function render() {
  const focus = captureFocus();
  $("map-title").textContent = sectorLabel();
  $("legend").innerHTML = renderLegend(sectorLabel());
  $("map-container").innerHTML = renderMap(records, state, selectedCode);
  $("table-container").innerHTML = renderTable(records, state, sort);
  $("map-container").hidden = state.view !== "map";
  $("table-container").hidden = state.view !== "table";
  $("view-map").setAttribute("aria-pressed", state.view === "map");
  $("view-table").setAttribute("aria-pressed", state.view === "table");
  document.querySelectorAll("[data-sector]").forEach((b) =>
    b.setAttribute("aria-pressed", b.dataset.sector === state.sector));
  document.querySelectorAll("[data-class]").forEach((b) => {
    const v = b.dataset.class === "insufficient" ? "insufficient" : Number(b.dataset.class);
    b.setAttribute("aria-pressed", state.classes.includes(v));
    b.classList.toggle("chip-on", state.classes.includes(v));
  });
  const visible = records.filter((r) => !isDimmed(r, state)).length;
  announce(`Showing ${visible} of 14 governorates. ${sectorLabel()}. Synthetic demo data.`);
  const selected = records.find((r) => r.code === selectedCode) || null;
  $("detail").innerHTML = renderDetail(selected, state.sector)
    + (selected ? `<p><button type="button" id="detail-close">Close detail (Esc)</button></p>` : "");
  const closeBtn = $("detail-close");
  if (closeBtn) closeBtn.addEventListener("click", closeDetail);
  // B3 drawer: overlay only when a governorate is selected; collapsed
  // (no layout space, inert, aria-hidden) otherwise.
  const drawer = $("detail-drawer");
  drawer.classList.toggle("drawer-open", Boolean(selected));
  drawer.setAttribute("aria-hidden", String(!selected));
  if ("inert" in drawer) drawer.inert = !selected;
  renderRail();
  renderTimeline();
  history.replaceState(null, "", serializeHash(state) || location.pathname + location.search);
  restoreFocus(focus);
}

function focusSelected(code) {
  const selector = state.view === "table"
    ? `.row-select[data-code="${code}"]` : `.tile[data-code="${code}"]`;
  document.querySelector(selector)?.focus();
}

function select(code) {
  selectedCode = code;
  render();
  const r = records.find((x) => x.code === code);
  announce(r.nsi === null
    ? `${r.nameEn}, ${r.code}, insufficient data selected.`
    : `${r.nameEn}, ${r.code}, severity ${r.nsi.toFixed(1)}, class ${r.severityClass} ${classLabel(r.severityClass)} selected.`);
  focusSelected(code); // keyboard focus survives selection re-render
}

function closeDetail() {
  const code = selectedCode;
  selectedCode = null;
  render();
  if (code) focusSelected(code); // tile in map view, row button in table view
}

function renderMethodology() {
  const weightRows = COMPONENTS.map((c) =>
    `<tr><th scope="row">${esc(c.label)}</th><td>${esc(c.concept)}</td><td>${c.weight.toFixed(2)}</td>
     <td>[${c.bounds[0]}, ${c.bounds[1]}]${c.invert ? " (inverted)" : ""}</td><td>${esc(c.boundNote)}</td></tr>`).join("");
  const thresholdRows = THRESHOLDS.map((t) =>
    `<tr><td>${t.class}</td><td>${t.min} – ${t.class === 5 ? "100" : `<${t.max}`}</td><td>${esc(t.label)}</td></tr>`).join("");
  const serviceRows = SERVICES.map((s) =>
    `<tr><th scope="row">${esc(s.label)}</th><td>${s.targetPer10k.toFixed(1)}</td><td>${esc(s.component)}</td></tr>`).join("");
  $("methodology-body").innerHTML = `
    <h3>Synthetic data</h3>
    <p>Every number here is invented to demonstrate method and interface. Nothing is measured,
    estimated, or sourced from OCHA, UN agencies, NGOs, or any authority.</p>
    <h3>Why a tile grid, not boundaries?</h3>
    <p>One equal-size tile per governorate (Admin-1), positioned to approximate relative geography.
    Equal area stops large, sparsely populated governorates dominating visually, and avoids implying
    boundary precision or territorial control. Damascus is enclaved by Rif Dimashq in reality; tiles
    are adjacent by design. Tile grid — not to scale, boundaries not shown.</p>
    <h3>Needs Severity Index (NSI)</h3>
    <p>Each component is normalized against fixed reference bounds:
    <code>norm(x) = clamp((x − lo)/(hi − lo), 0, 1) × 100</code> (coverage indicators inverted).
    Fixed bounds — not sample min/max — keep scores comparable if data changes.
    <code>NSI = Σ(wᵢ × normᵢ) / Σwᵢ</code> over available components (computed from unrounded
    normalized values), rounded and displayed to 1 decimal everywhere so a printed score can
    never contradict its class. Per-component contributions are rounded by largest remainder
    so they sum exactly to the NSI. Life-sustaining sectors carry the highest weights; weights are a
    modelling choice, not a finding.</p>
    <div class="table-scroll"><table><caption>Components, weights and normalization bounds (from config)</caption>
    <thead><tr><th scope="col">Component</th><th scope="col">Demo indicator concept</th><th scope="col">Weight</th><th scope="col">Bounds</th><th scope="col">Justification</th></tr></thead>
    <tbody>${weightRows}</tbody></table></div>
    <h3>Missing data (no silent imputation)</h3>
    <p>Missing components are excluded and weights renormalized. Completeness = sum of available
    weights. Below 0.70 completeness or fewer than 4 of 6 components, NSI is null: the tile is
    hatched in cyan, labelled “Insufficient data”, excluded from ranking but still selectable.
    Partial scores carry a ◐ badge.</p>
    <h3>Severity classes (fixed thresholds)</h3>
    <div class="table-scroll"><table><caption>Fixed class thresholds — same meaning across datasets</caption>
    <thead><tr><th scope="col">Class</th><th scope="col">NSI range</th><th scope="col">Label</th></tr></thead>
    <tbody>${thresholdRows}</tbody></table></div>
    <h3>Service coverage gaps</h3>
    <p><code>coveragePer10k = facilities / population × 10,000</code>;
    <code>gapRatio = clamp((target − coverage)/target, 0, 1)</code>. Targets below are illustrative
    demo benchmarks, not Sphere/WHO standards. Gaps are a companion view and do not feed the NSI.</p>
    <div class="table-scroll"><table><caption>Demo service targets per 10k population</caption>
    <thead><tr><th scope="col">Service</th><th scope="col">Target/10k</th><th scope="col">Related component</th></tr></thead>
    <tbody>${serviceRows}</tbody></table></div>
    <h3>Governorate codes</h3><p>${esc(COD_NOTE)}</p>
    <h3>Limitations</h3>
    <ul><li>Governorates weighted equally regardless of population; no population-weighted roll-up.</li>
    <li>No sub-governorate (Admin-2/3) variation; within-governorate differences are invisible.</li>
    <li>Demo benchmarks and bounds; index is sensitive to weight choices.</li>
    <li>Filtered-out tiles dim to 35% opacity, intentionally below AA text contrast as a
    de-emphasis state; their values remain in the table and detail panel.</li>
    <li>The timeline strip shows synthetic illustrative months around the synthetic mean; the dataset is a single invented snapshot, not a time series.</li>
    <li>Synthetic data only — no operational use.</li></ul>
    <h3>Adapting to real data</h3>
    <p>Replace <code>src/data.js</code>, verify the COD-AB version and record <code>codVersion</code>,
    cite sources per indicator, and re-validate bounds, weights and thresholds with sector leads.</p>`;
}

function initControls() {
  $("sector-filters").innerHTML =
    `<button type="button" data-sector="all">All sectors (NSI)</button>` +
    COMPONENTS.map((c) => `<button type="button" data-sector="${c.key}">${esc(c.label)}</button>`).join("");
  $("class-filters").innerHTML =
    THRESHOLDS.map((t) => `<button type="button" data-class="${t.class}" class="chip">${t.class} ${esc(t.label)}</button>`).join("") +
    `<button type="button" data-class="insufficient" class="chip">Insufficient data</button>`;

  $("sector-filters").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-sector]");
    if (btn) { state.sector = btn.dataset.sector; render(); }
  });
  $("class-filters").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-class]");
    if (!btn) return;
    const v = btn.dataset.class === "insufficient" ? "insufficient" : Number(btn.dataset.class);
    state.classes = state.classes.includes(v)
      ? state.classes.filter((c) => c !== v) : [...state.classes, v];
    render();
  });
  $("search").addEventListener("input", (e) => {
    state.search = e.target.value;
    render();
    if (state.search && !records.some((r) => matchesSearch(r, state.search))) {
      announce(`No governorates match “${state.search}”.`);
    }
  });
  $("view-map").addEventListener("click", () => { state.view = "map"; render(); });
  $("view-table").addEventListener("click", () => { state.view = "table"; render(); });
  $("reset").addEventListener("click", () => {
    state = { ...DEFAULT_STATE, classes: [] };
    $("search").value = "";
    selectedCode = null;
    render();
  });
  $("export").addEventListener("click", () => downloadCSV(records));
  $("ranking").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-rank-code]");
    if (btn) select(btn.dataset.rankCode);
  });

  $("map-container").addEventListener("click", (e) => {
    const tile = e.target.closest(".tile");
    if (tile) select(tile.dataset.code);
  });
  $("map-container").addEventListener("keydown", (e) => {
    const tile = e.target.closest(".tile");
    if (!tile) return;
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select(tile.dataset.code); }
    const dirs = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
    if (dirs[e.key]) {
      e.preventDefault();
      const [dc, dr] = dirs[e.key];
      const col = Number(tile.dataset.col) + dc, row = Number(tile.dataset.row) + dr;
      // Nearest tile in that direction (grid has holes).
      const candidates = records
        .filter((r) => (dc !== 0 ? Math.sign(r.grid.col - Number(tile.dataset.col)) === dc && r.grid.row === Number(tile.dataset.row)
                                 : Math.sign(r.grid.row - Number(tile.dataset.row)) === dr && r.grid.col === Number(tile.dataset.col)))
        .sort((a, b) => Math.abs(a.grid.col - col) + Math.abs(a.grid.row - row)
                      - (Math.abs(b.grid.col - col) + Math.abs(b.grid.row - row)));
      if (candidates[0]) {
        document.querySelector(`.tile[data-code="${candidates[0].code}"]`)?.focus();
      }
    }
  });
  $("table-container").addEventListener("click", (e) => {
    const sortBtn = e.target.closest("[data-sort]");
    if (sortBtn) {
      const f = sortBtn.dataset.sort;
      sort = { field: f, dir: sort.field === f ? -sort.dir : (f === "nsi" || f === "completeness" ? -1 : 1) };
      render();
      return;
    }
    const rowBtn = e.target.closest(".row-select[data-code]");
    if (rowBtn) { select(rowBtn.dataset.code); return; }
    const row = e.target.closest("tr[data-code]");
    if (row) select(row.dataset.code);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && selectedCode) closeDetail();
  });
  window.addEventListener("hashchange", () => {
    state = parseHash(location.hash);
    $("search").value = state.search;
    render();
  });
}

initControls();
renderMethodology();
if (dataWarning) {
  const el = $("data-warning");
  el.textContent = dataWarning;
  el.hidden = false;
}
if (state.search) $("search").value = state.search;
render();
