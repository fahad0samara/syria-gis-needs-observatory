// SYNTHETIC DEMO DATA — every number in this project is invented for
// demonstration of method and interface. Not measured, estimated, or sourced
// from OCHA, UN agencies, NGOs, or any authority. Never quote as a real
// statistic about Syria.
// Single source of truth: map, table, legend, methodology and CSV export all
// consume this config, so they can never disagree.
export const DISCLAIMER =
  "SYNTHETIC DEMO DATA — every number is invented for demonstration of method and interface. " +
  "It is not measured, estimated, or sourced from OCHA, UN agencies, NGOs, or any authority, " +
  "and must never be quoted or reused as a real statistic about Syria.";

export const COMPONENTS = Object.freeze([
  { key: "food", label: "Food security gap", weight: 0.25,
    concept: "% households with inadequate food consumption (synthetic)",
    bounds: [5, 75], invert: false,
    boundNote: "5% = reference best case, 75% = reference worst case (demo bounds)" },
  { key: "health", label: "Health access gap", weight: 0.20,
    concept: "Functional primary-care coverage % (synthetic); inverted to a gap",
    bounds: [20, 95], invert: true,
    boundNote: "Coverage 95% = reference best, 20% = reference worst; gap = 100 − norm(coverage)" },
  { key: "wash", label: "WASH gap", weight: 0.15,
    concept: "% without safe water/sanitation access (synthetic)",
    bounds: [5, 80], invert: false,
    boundNote: "5% = reference best case, 80% = reference worst case (demo bounds)" },
  { key: "shelter", label: "Shelter & NFI gap", weight: 0.15,
    concept: "% in inadequate shelter (synthetic)",
    bounds: [0, 70], invert: false,
    boundNote: "0% = reference best case, 70% = reference worst case (demo bounds)" },
  { key: "education", label: "Education gap", weight: 0.10,
    concept: "% children out of school (synthetic)",
    bounds: [5, 65], invert: false,
    boundNote: "5% = reference best case, 65% = reference worst case (demo bounds)" },
  { key: "displacement", label: "Displacement pressure", weight: 0.15,
    concept: "Displaced share of population %, capped (synthetic)",
    bounds: [0, 60], invert: false,
    boundNote: "0% = reference best case, 60% = reference worst case (demo bounds)" },
]);

export const WEIGHTS = Object.freeze(
  Object.fromEntries(COMPONENTS.map((c) => [c.key, c.weight])),
);
export const BOUNDS = Object.freeze(
  Object.fromEntries(COMPONENTS.map((c) => [c.key, c.bounds])),
);

// Missing-data rule: never impute; renormalize weights over available
// components; below these floors the NSI is null (insufficient data).
export const MIN_COMPLETENESS = 0.70;
export const MIN_COMPONENTS = 4;

export const THRESHOLDS = Object.freeze([
  { class: 1, min: 0, max: 20, label: "Low" },
  { class: 2, min: 20, max: 40, label: "Moderate" },
  { class: 3, min: 40, max: 60, label: "High" },
  { class: 4, min: 60, max: 80, label: "Severe" },
  { class: 5, min: 80, max: 100.0001, label: "Extreme" }, // inclusive top
]);

// JIAF-style severity scale 1-5 (Tactical Glass HUD spec): deep blue ->
// amber -> orange -> red -> crimson. Text/fill pairs verified for WCAG AA
// contrast (>= 4.5:1) in tests: dark text on the amber/orange steps,
// white on blue/red/crimson. Insufficient data = dark slate tile with a
// cyan diagonal hatch (see map.js) so "no data" can never read as "low".
// Note: filtered-out tiles are dimmed to 35% opacity (spec §6.3) by design, which
// intentionally de-emphasises them below AA text contrast; their values
// remain available in the table/detail (known trade-off, see README).
export const COLOURS = Object.freeze({
  1: { fill: "#1E3A5F", text: "#FFFFFF" },
  2: { fill: "#CA8A04", text: "#171106" },
  3: { fill: "#EA580C", text: "#171106" },
  4: { fill: "#DC2626", text: "#FFFFFF" },
  5: { fill: "#9F1239", text: "#FFFFFF" },
  insufficient: { fill: "#16202E", text: "#E6F6FF" },
});

// Service coverage benchmarks: illustrative demo targets per 10k population,
// NOT Sphere/WHO standards. `component` declares the service -> NSI mapping
// explicitly (companion view only; gaps do not feed the NSI, no double count).
export const SERVICES = Object.freeze([
  { key: "healthFacilities", label: "Health facilities", targetPer10k: 2.0, component: "health" },
  { key: "waterPoints", label: "Water points", targetPer10k: 4.0, component: "wash" },
  { key: "schools", label: "Schools", targetPer10k: 3.0, component: "education" },
  { key: "distributionPoints", label: "Distribution points", targetPer10k: 1.5, component: "food" },
]);
export const TARGETS = Object.freeze(
  Object.fromEntries(SERVICES.map((s) => [s.key, s.targetPer10k])),
);

export const COD_NOTE =
  "Codes follow the OCHA Common Operational Dataset (COD-AB) Admin-1 concept (SY + two digits). " +
  "This demo mapping must be verified against the current OCHA COD-AB Syria release (and codVersion recorded) before any real-data use.";
export const COD_VERSION = "demo-mapping-unverified";
