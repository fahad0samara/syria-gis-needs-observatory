// node --test tests/  (zero dependencies)
import { test } from "node:test";
import assert from "node:assert/strict";
import { COMPONENTS, WEIGHTS, THRESHOLDS } from "../src/config.js";
import { GOVERNORATES } from "../src/data.js";
import {
  normalizeComponent, classify, coverageGap,
  computeGovernorate, computeAll, validateData,
} from "../src/severity.js";
import { matchesSearch, sortRecords, parseHash, serializeHash, activeScore } from "../src/filters.js";
import { toCSV } from "../src/export.js";

test("weights sum to exactly 1.0; thresholds contiguous 0-100", () => {
  const sum = Object.values(WEIGHTS).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum - 1) < 1e-9, `sum=${sum}`);
  assert.equal(THRESHOLDS[0].min, 0);
  for (let i = 1; i < THRESHOLDS.length; i++) {
    assert.equal(THRESHOLDS[i].min, THRESHOLDS[i - 1].max);
  }
  assert.ok(THRESHOLDS.at(-1).max > 100);
});

test("normalization: bounds, clipping flag, inversion", () => {
  // food bounds [5,75]
  assert.equal(normalizeComponent("food", 5).normalized, 0);
  assert.equal(normalizeComponent("food", 75).normalized, 100);
  assert.equal(normalizeComponent("food", 40).normalized, 50);
  const clipped = normalizeComponent("food", 95);
  assert.equal(clipped.normalized, 100);
  assert.equal(clipped.clipped, true);
  assert.equal(normalizeComponent("food", 40).clipped, false);
  // health is coverage [20,95], inverted: full coverage => gap 0
  assert.equal(normalizeComponent("health", 95).normalized, 0);
  assert.equal(normalizeComponent("health", 20).normalized, 100);
  assert.equal(normalizeComponent("food", null), null);
});

test("hand-computed NSI fixture", () => {
  // All components at normalized 50 => NSI 50 regardless of weights.
  const mid = Object.fromEntries(COMPONENTS.map((c) => [c.key, (c.bounds[0] + c.bounds[1]) / 2]));
  const record = { code: "SY01", nameEn: "X", nameAr: "س", grid: { col: 1, row: 1 },
    populationSynthetic: 100000, components: mid,
    services: { healthFacilities: 20, waterPoints: 40, schools: 30, distributionPoints: 15 },
    updatedDemo: "2026-01-01" };
  const out = computeGovernorate(record);
  assert.equal(out.nsi, 50);
  assert.equal(out.severityClass, 3);
  assert.equal(out.completeness, 1);
  const contribSum = Object.values(out.contributions).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(contribSum - 50) < 0.6, `contributions sum ${contribSum}`);
});

test("missing-data renormalization + null path + boundaries", () => {
  const base = GOVERNORATES.find((g) => g.code === "SY01");
  // Drop education (0.10): completeness 0.90, partial, still scored.
  const partial = computeGovernorate({ ...base, components: { ...base.components, education: null } });
  assert.equal(partial.completeness, 0.9);
  assert.equal(partial.partial, true);
  assert.notEqual(partial.nsi, null);
  // Exactly 0.70 completeness / 4 components: drop food(0.25)+education(0.10)=0.65 no;
  // drop shelter(0.15)+education(0.10)+... use health(0.20)+education(0.10)=0.70 exactly, 4 present.
  const boundary = computeGovernorate({ ...base,
    components: { ...base.components, health: null, education: null } });
  assert.equal(boundary.completeness, 0.7);
  assert.equal(boundary.componentsPresent, 4);
  assert.notEqual(boundary.nsi, null);
  // Below floor: only 3 present.
  const insufficient = computeGovernorate({ ...base,
    components: { food: 50, health: 50, wash: 50, shelter: null, education: null, displacement: null } });
  assert.equal(insufficient.nsi, null);
  assert.equal(insufficient.severityClass, null);
  // All missing: null, no crash.
  const empty = computeGovernorate({ ...base,
    components: { food: null, health: null, wash: null, shelter: null, education: null, displacement: null } });
  assert.equal(empty.nsi, null);
  assert.equal(empty.completeness, 0);
});

test("demo dataset exercises insufficient + partial paths", () => {
  const all = computeAll(GOVERNORATES);
  assert.ok(all.some((g) => g.nsi === null), "at least one insufficient-data");
  assert.ok(all.some((g) => g.partial), "at least one partial");
  assert.equal(all.length, 14);
});

test("classify thresholds", () => {
  assert.equal(classify(0), 1); assert.equal(classify(19.9), 1);
  assert.equal(classify(20), 2); assert.equal(classify(40), 3);
  assert.equal(classify(60), 4); assert.equal(classify(80), 5);
  assert.equal(classify(100), 5); assert.equal(classify(null), null);
});

test("coverage gap formula edge cases", () => {
  assert.equal(coverageGap(20, 100000, 2).gapRatio, 0);      // at target
  assert.equal(coverageGap(0, 100000, 2).gapRatio, 1);       // zero facilities
  assert.equal(coverageGap(50, 100000, 2).gapRatio, 0);      // above target, clamped
  assert.equal(coverageGap(20, 0, 2).gapRatio, null);        // population 0
  assert.equal(coverageGap(20, 0, 2).coveragePer10k, null);
  assert.equal(coverageGap(null, 100000, 2).gapRatio, null); // missing facilities
  assert.equal(coverageGap(10, 100000, 2).gapRatio, 0.5);
});

test("data validation rejects duplicates and out-of-range", () => {
  assert.equal(validateData(GOVERNORATES), true);
  const dupCode = [...GOVERNORATES, { ...GOVERNORATES[0], grid: { col: 9, row: 9 } }];
  assert.throws(() => validateData(dupCode), /Duplicate governorate code/);
  const dupCell = GOVERNORATES.map((g, i) => i === 1 ? { ...g, grid: GOVERNORATES[0].grid } : g);
  assert.throws(() => validateData(dupCell), /Duplicate grid cell/);
  const bad = GOVERNORATES.map((g, i) => i === 0
    ? { ...g, components: { ...g.components, food: 140 } } : g);
  assert.throws(() => validateData(bad), /out of range/);
});

test("all 14 codes SY01-SY14 exactly once, EN+AR names", () => {
  const codes = GOVERNORATES.map((g) => g.code).sort();
  assert.deepEqual(codes, Array.from({ length: 14 }, (_, i) => `SY${String(i + 1).padStart(2, "0")}`));
  for (const g of GOVERNORATES) { assert.ok(g.nameEn); assert.ok(g.nameAr); }
});

test("search matches EN/AR/code, case-insensitive", () => {
  const idlib = GOVERNORATES.find((g) => g.code === "SY07");
  assert.ok(matchesSearch(idlib, "idlib"));
  assert.ok(matchesSearch(idlib, "SY07"));
  assert.ok(matchesSearch(idlib, "إدلب"));
  assert.ok(!matchesSearch(idlib, "homs"));
});

test("sort: null NSI always last both directions", () => {
  const all = computeAll(GOVERNORATES);
  assert.equal(sortRecords(all, "nsi", -1).at(-1).nsi, null);
  assert.equal(sortRecords(all, "nsi", 1).at(-1).nsi, null);
  assert.equal(sortRecords(all, "nsi", -1)[0].code, "SY07"); // highest NSI
});

test("hash state round-trips; invalid hash falls back", () => {
  const state = { sector: "wash", classes: [4, 5], search: "", view: "table" };
  const parsed = parseHash(serializeHash(state));
  assert.equal(parsed.sector, "wash");
  assert.deepEqual(parsed.classes, [4, 5]);
  assert.equal(parsed.view, "table");
  const bad = parseHash("#sector=nope&class=99,abc");
  assert.equal(bad.sector, "all");
  assert.deepEqual(bad.classes, []);
});

test("sector focus score + CSV disclaimer/rows/null handling", () => {
  const all = computeAll(GOVERNORATES);
  const quneitra = all.find((g) => g.code === "SY14");
  assert.equal(activeScore(quneitra, "wash"), null); // missing component => hatch
  const csv = toCSV(all);
  assert.ok(csv.includes("SYNTHETIC DEMO DATA"));
  const dataLines = csv.replace("\uFEFF", "").trim().split("\r\n").slice(3);
  assert.equal(dataLines.length, 14);
  const qLine = dataLines.find((l) => l.startsWith("SY14"));
  assert.ok(qLine.includes("insufficient-data"));
});
