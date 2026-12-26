// Critic round-1 regression tests (G-1..G-7). Zero dependencies.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { COLOURS, COMPONENTS } from "../src/config.js";
import { GOVERNORATES } from "../src/data.js";
import {
  normalizeComponent, classify, coverageGap,
  computeGovernorate, computeAll, validateData, insufficientRecords,
} from "../src/severity.js";
import { matchesSearch, activeScore } from "../src/filters.js";
import { toCSV, csvCell } from "../src/export.js";
import { renderMap, tileAccessibleName } from "../src/map.js";
import { renderTable } from "../src/table.js";
import { renderDetail } from "../src/detail.js";

const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

test("G-1 every text/fill pair meets WCAG AA >= 4.5:1", () => {
  for (const [cls, { fill, text }] of Object.entries(COLOURS)) {
    const ratio = contrast(fill, text);
    assert.ok(ratio >= 4.5, `class ${cls}: ${text} on ${fill} = ${ratio.toFixed(2)}:1`);
  }
});

test("G-2 focus preservation wiring present in main.js", () => {
  const main = readFileSync(new URL("../src/main.js", import.meta.url), "utf8");
  assert.ok(main.includes("captureFocus") && main.includes("restoreFocus(focus)"));
  assert.ok(main.includes("focusSelected(code)"), "select refocuses tile/row");
  assert.ok(main.includes('state.view === "table"'), "closeDetail focuses visible view");
  assert.ok(main.includes('$("search").value = state.search'), "hashchange syncs search input");
});

test("G-3 displayed 1-decimal score never contradicts class at boundaries", () => {
  // All components normalized to 79.6 => NSI 79.6, class 4 Severe (not "80").
  const record = { code: "SY01", nameEn: "X", nameAr: "س", grid: { col: 1, row: 1 },
    populationSynthetic: 100000,
    components: Object.fromEntries(COMPONENTS.map((c) => {
      const [lo, hi] = c.bounds;
      const at = lo + 0.796 * (hi - lo);
      return [c.key, c.invert ? lo + (1 - 0.796) * (hi - lo) : at];
    })),
    services: {}, updatedDemo: "2026-01-01" };
  const out = computeGovernorate(record);
  assert.equal(out.nsi, 79.6);
  assert.equal(out.severityClass, 4);
  const state = { sector: "all", classes: [], search: "", view: "map" };
  const map = renderMap([out], state, null);
  assert.ok(map.includes(">79.6<"), "tile shows 79.6");
  assert.ok(!map.includes(">80<"), "tile must not show rounded 80");
  assert.ok(tileAccessibleName(out, "all").includes("severity 79.6, class 4"));
  const table = renderTable([out], state, { field: "nsi", dir: -1 });
  assert.ok(table.includes("<td>79.6</td>"));
  assert.ok(renderDetail(out).includes("NSI 79.6"));
  for (const boundary of [19.6, 39.6, 59.6]) {
    assert.equal(classify(boundary), Math.floor(boundary / 20) + 1);
    assert.ok(boundary.toFixed(1).startsWith(String(Math.floor(boundary))));
  }
});

test("G-4 NaN/negative validation; invalid data never rendered as values", () => {
  const base = GOVERNORATES[0];
  assert.equal(normalizeComponent("food", NaN), null);
  assert.equal(normalizeComponent("food", Infinity), null);
  const nanRec = computeGovernorate({ ...base, components: { ...base.components, food: NaN } });
  assert.equal(nanRec.componentsPresent, 5, "NaN not counted present");
  assert.ok(nanRec.completeness < 1);
  assert.equal(coverageGap(-10, 1000, 2).coveragePer10k, null);
  assert.equal(coverageGap(NaN, 1000, 2).gapRatio, null);
  assert.equal(coverageGap(10, NaN, 2).gapRatio, null);
  assert.throws(() => validateData([{ ...base, grid: { col: 1.5, row: -2 } }]), /grid/);
  assert.throws(() => validateData([{ ...base, populationSynthetic: -5 }]), /population/);
  assert.throws(() => validateData([{ ...base, services: { ...base.services, schools: -1 } }]), /schools/);
  assert.throws(() => validateData([{ ...base, components: { ...base.components, food: NaN } }]), /food/);
  // Fallback: duplicates removed, all insufficient, no NaN anywhere.
  const fallback = insufficientRecords([base, base, { ...base, code: "SY02", grid: { col: 1.5, row: -2 } }]);
  assert.equal(fallback.length, 2);
  assert.ok(fallback.every((r) => r.nsi === null && r.severityClass === null));
});

test("G-5 sector focus reaches the table (score, class, header)", () => {
  const all = computeAll(GOVERNORATES);
  const state = { sector: "wash", classes: [], search: "", view: "table" };
  const table = renderTable(all, state, { field: "nsi", dir: -1 });
  assert.ok(table.includes("WASH gap (normalized)"));
  const idlib = all.find((r) => r.code === "SY07");
  const washScore = activeScore(idlib, "wash");
  assert.ok(table.includes(`<td>${washScore.toFixed(1)}</td>`));
  assert.ok(table.includes(`${classify(washScore)} ·`), "class of component, not NSI");
  assert.ok(table.includes('aria-sort="descending"'));
  assert.ok(!table.includes('tabindex="0" aria-label'), "no aria-label on tr");
  // Detail labels sector focus while showing full NSI.
  assert.ok(renderDetail(idlib, "wash").includes("focused on the WASH gap"));
});

test("G-6 contributions sum exactly to NSI for every scored governorate", () => {
  for (const r of computeAll(GOVERNORATES)) {
    if (r.nsi === null) continue;
    const sumTenths = Object.values(r.contributions)
      .filter((v) => v !== null).reduce((s, v) => s + Math.round(v * 10), 0);
    assert.equal(sumTenths, Math.round(r.nsi * 10), `${r.code} contributions vs NSI ${r.nsi}`);
  }
});

test("G-7 CSV disclaimer rows quoted single-field; search variants", () => {
  const csv = toCSV(computeAll(GOVERNORATES));
  const lines = csv.replace("\uFEFF", "").trim().split("\r\n");
  assert.ok(lines[0].startsWith('"# SYNTHETIC DEMO DATA'), "disclaimer quoted");
  assert.ok(lines[0].endsWith('"'));
  assert.ok(lines[1].startsWith('"# codVersion:'));
  const headerFields = lines[2].split(",").length;
  assert.ok(headerFields >= 20);
  assert.equal(lines.length, 2 + 1 + 14);
  assert.equal(csvCell("=2+2"), "'=2+2");
  const idlib = GOVERNORATES.find((g) => g.code === "SY07");
  assert.ok(matchesSearch(idlib, "Idleb"));
  assert.ok(matchesSearch(idlib, "إدلبَ"), "Arabic with diacritic");
  assert.ok(matchesSearch(idlib, "SY 07"));
  assert.ok(matchesSearch(idlib, "sy-07"));
  // Deep-frozen demo data.
  assert.ok(Object.isFrozen(GOVERNORATES[0].components));
  assert.ok(Object.isFrozen(GOVERNORATES[0].grid));
  // No file:// claim in README (only the correction that it does not work).
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  assert.ok(!readme.includes("works from `file://`"));
});
