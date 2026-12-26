// Pure logic, no DOM — testable in Node. SYNTHETIC DEMO DATA throughout.
import {
  COMPONENTS, WEIGHTS, THRESHOLDS, SERVICES,
  MIN_COMPLETENESS, MIN_COMPONENTS,
} from "./config.js";

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const round1 = (v) => Math.round(v * 10) / 10;
const isFiniteNumber = (v) => typeof v === "number" && Number.isFinite(v);

/** Fixed-bound normalization: norm(x) = clamp((x-lo)/(hi-lo),0,1)*100.
 *  Inverted (coverage) indicators flip to a gap. Out-of-bounds is clipped
 *  and flagged, never silently absorbed. Missing or non-finite (NaN /
 *  Infinity / non-number) values are treated as missing — never counted
 *  as present. `normalized` is rounded to 1 decimal for display; `exact`
 *  is the unrounded value used for NSI aggregation. */
export function normalizeComponent(key, value) {
  const comp = COMPONENTS.find((c) => c.key === key);
  if (!comp) throw new Error(`Unknown component: ${key}`);
  if (!isFiniteNumber(value)) return null;
  const [lo, hi] = comp.bounds;
  const clipped = value < lo || value > hi;
  let exact = clamp01((value - lo) / (hi - lo)) * 100;
  if (comp.invert) exact = 100 - exact;
  return { raw: value, normalized: round1(exact), exact, clipped };
}

export function classify(score) {
  if (!isFiniteNumber(score)) return null;
  for (const t of THRESHOLDS) {
    if (score >= t.min && score < t.max) return t.class;
  }
  return null;
}
export const classLabel = (cls) =>
  cls === null ? "Insufficient data" : THRESHOLDS.find((t) => t.class === cls).label;

/** coveragePer10k = facilities/population*10000;
 *  gapRatio = clamp((target-coverage)/target, 0, 1).
 *  Missing/negative/non-finite facilities, population or target => null
 *  (shown as —, never NaN/Infinity or a negative coverage).
 *  Zero facilities with population > 0 => coverage 0, gap 1. */
export function coverageGap(facilities, population, targetPer10k) {
  if (!isFiniteNumber(facilities) || facilities < 0
      || !isFiniteNumber(population) || population <= 0
      || !isFiniteNumber(targetPer10k) || targetPer10k <= 0) {
    return { coveragePer10k: null, gapRatio: null, targetPer10k };
  }
  const coveragePer10k = (facilities / population) * 10000;
  const gapRatio = clamp01((targetPer10k - coveragePer10k) / targetPer10k);
  return {
    coveragePer10k: Math.round(coveragePer10k * 100) / 100,
    gapRatio: Math.round(gapRatio * 1000) / 1000,
    targetPer10k,
  };
}

/** Round contributions to 1 decimal by largest remainder so they sum
 *  EXACTLY to the (1-decimal) NSI — re-derivable by hand from the panel. */
function contributionsSummingTo(exactByKey, nsi) {
  const keys = Object.keys(exactByKey).filter((k) => exactByKey[k] !== null);
  const out = {};
  if (nsi === null) {
    for (const k of Object.keys(exactByKey)) out[k] = null;
    return out;
  }
  const targetTenths = Math.round(nsi * 10);
  const parts = keys.map((k) => {
    const tenths = exactByKey[k] * 10;
    return { k, floor: Math.floor(tenths), remainder: tenths - Math.floor(tenths) };
  });
  let remaining = targetTenths - parts.reduce((s, p) => s + p.floor, 0);
  parts.sort((a, b) => b.remainder - a.remainder);
  for (const p of parts) {
    const extra = remaining > 0 ? 1 : 0;
    if (extra) remaining -= 1;
    out[p.k] = (p.floor + extra) / 10;
  }
  for (const k of Object.keys(exactByKey)) if (!(k in out)) out[k] = null;
  return out;
}

/** Derive NSI etc. for one governorate record. Missing/non-finite
 *  components are excluded and weights renormalized (never imputed).
 *  Completeness < 0.70 or < 4 of 6 components => nsi null, class null
 *  (insufficient data). NSI is computed from unrounded normalized values
 *  and displayed to 1 decimal everywhere, so the printed score can never
 *  contradict its class at a boundary (e.g. 79.6 Severe, not "80"). */
export function computeGovernorate(record) {
  const normalized = {}, clipped = {}, exactContrib = {};
  let weightSum = 0, weighted = 0, present = 0;
  const exactNorm = {};
  for (const comp of COMPONENTS) {
    const result = normalizeComponent(comp.key, record.components?.[comp.key]);
    if (result === null) {
      normalized[comp.key] = null; clipped[comp.key] = false; exactNorm[comp.key] = null;
      continue;
    }
    normalized[comp.key] = result.normalized;
    exactNorm[comp.key] = result.exact;
    clipped[comp.key] = result.clipped;
    weightSum += comp.weight;
    weighted += comp.weight * result.exact;
    present += 1;
  }
  const completeness = Math.round(weightSum * 1000) / 1000;
  const sufficient = completeness >= MIN_COMPLETENESS && present >= MIN_COMPONENTS;
  const nsi = sufficient ? round1(weighted / weightSum) : null;
  for (const comp of COMPONENTS) {
    exactContrib[comp.key] = exactNorm[comp.key] === null || !sufficient
      ? null
      : (comp.weight * exactNorm[comp.key]) / weightSum;
  }
  const contributions = contributionsSummingTo(exactContrib, nsi);
  const gaps = {};
  for (const svc of SERVICES) {
    gaps[svc.key] = {
      facilities: record.services?.[svc.key] ?? null,
      ...coverageGap(record.services?.[svc.key], record.populationSynthetic, svc.targetPer10k),
    };
  }
  return {
    ...record,
    normalized, contributions, clipped, gaps,
    completeness,
    componentsPresent: present,
    partial: sufficient && completeness < 1,
    nsi,
    severityClass: classify(nsi),
  };
}

export const computeAll = (records) => records.map(computeGovernorate);

/** Dev-time validation: fail loud (naming the governorate code) on
 *  duplicate codes/grid cells, non-integer grid positions, negative or
 *  non-finite population/facility counts, or out-of-range components,
 *  rather than rendering a silently wrong map. */
export function validateData(records) {
  const codes = new Set(), cells = new Set();
  for (const r of records) {
    if (!/^SY(0[1-9]|1[0-4])$/.test(r.code || "")) throw new Error(`Invalid code: ${r.code}`);
    if (codes.has(r.code)) throw new Error(`Duplicate governorate code: ${r.code}`);
    codes.add(r.code);
    if (!Number.isInteger(r.grid?.col) || !Number.isInteger(r.grid?.row)
        || r.grid.col < 1 || r.grid.row < 1) {
      throw new Error(`Invalid grid position for ${r.code}: col=${r.grid?.col}, row=${r.grid?.row}`);
    }
    const cell = `${r.grid.col},${r.grid.row}`;
    if (cells.has(cell)) throw new Error(`Duplicate grid cell ${cell} (${r.code})`);
    cells.add(cell);
    if (!r.nameEn || !r.nameAr) throw new Error(`Missing EN/AR name for ${r.code}`);
    if (!isFiniteNumber(r.populationSynthetic) || r.populationSynthetic <= 0) {
      throw new Error(`Invalid populationSynthetic for ${r.code}: ${r.populationSynthetic}`);
    }
    for (const comp of COMPONENTS) {
      const v = r.components?.[comp.key];
      if (v !== null && v !== undefined && (!isFiniteNumber(v) || v < 0 || v > 100)) {
        throw new Error(`Component ${comp.key} out of range [0,100] for ${r.code}: ${v}`);
      }
    }
    for (const svc of SERVICES) {
      const v = r.services?.[svc.key];
      if (v !== null && v !== undefined && (!isFiniteNumber(v) || v < 0)) {
        throw new Error(`Service count ${svc.key} invalid for ${r.code}: ${v}`);
      }
    }
  }
  return true;
}

/** Safe fallback when validation fails: every governorate rendered as
 *  insufficient data (deduplicated by code, sanitised grid/population),
 *  never the invalid values themselves. */
export function insufficientRecords(records) {
  const seen = new Set();
  const out = [];
  let fallbackCol = 1;
  for (const r of records) {
    if (seen.has(r.code)) continue;
    seen.add(r.code);
    const gridOk = Number.isInteger(r.grid?.col) && Number.isInteger(r.grid?.row)
      && r.grid.col >= 1 && r.grid.row >= 1;
    out.push(computeGovernorate({
      ...r,
      grid: gridOk ? r.grid : { col: fallbackCol++, row: 7 },
      populationSynthetic: isFiniteNumber(r.populationSynthetic) && r.populationSynthetic > 0
        ? r.populationSynthetic : 0,
      components: Object.fromEntries(COMPONENTS.map((c) => [c.key, null])),
      services: Object.fromEntries(SERVICES.map((s) => [s.key, null])),
    }));
  }
  return out;
}

export { WEIGHTS };
