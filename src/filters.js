// Filter/search/sort/hash-state logic (pure). SYNTHETIC DEMO DATA.
import { COMPONENTS } from "./config.js";

export const SECTORS = ["all", ...COMPONENTS.map((c) => c.key)];
export const DEFAULT_STATE = Object.freeze({ sector: "all", classes: [], search: "", view: "map" });

const stripDiacritics = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
// Arabic normalisation: strip tashkeel/tatweel, unify letter variants.
const normalizeArabic = (s) => String(s)
  .replace(/[\u064B-\u0652\u0640]/g, "")
  .replace(/[إأآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي");
const compactCode = (s) => String(s).toLowerCase().replace(/[\s-]/g, "");
// Common transliteration variants per code.
const SEARCH_ALIASES = {
  SY02: ["halab"], SY03: ["rural damascus", "rif dimashq"], SY06: ["lattakia", "latakia"],
  SY07: ["idleb", "idlib"], SY08: ["al-hasakeh", "hasakah", "hasakeh"],
  SY09: ["deir-ez-zor", "deir ez zor"], SY10: ["tartous", "tartus"],
  SY11: ["ar-raqqa", "raqqa"], SY12: ["dar'a", "daraa"],
  SY13: ["as-sweida", "sweida", "suwayda"], SY14: ["quneitra", "kunaitra"],
};

export function matchesSearch(record, query) {
  const raw = String(query || "").trim();
  if (!raw) return true;
  const q = stripDiacritics(raw.toLowerCase());
  const haystacks = [record.nameEn, ...(SEARCH_ALIASES[record.code] || [])]
    .map((s) => stripDiacritics(s.toLowerCase()));
  if (haystacks.some((h) => h.includes(q))) return true;
  if (compactCode(record.code).includes(compactCode(raw))) return true; // "SY 07"
  return normalizeArabic(record.nameAr).includes(normalizeArabic(raw));
}

/** Score shown for the active sector: NSI, or one component's normalized
 *  score (same class thresholds). Missing component => null (hatch). */
export function activeScore(record, sector) {
  return sector === "all" ? record.nsi : record.normalized[sector];
}

export function isDimmed(record, state) {
  if (!matchesSearch(record, state.search)) return true;
  if (!state.classes.length) return false;
  const score = activeScore(record, state.sector);
  // Class of the active score (NSI or single component), same thresholds.
  const effective = score === null ? "insufficient"
    : score < 20 ? 1 : score < 40 ? 2 : score < 60 ? 3 : score < 80 ? 4 : 5;
  return !state.classes.includes(effective);
}

/** Sort with null score always last, regardless of direction. When a
 *  sector focus is active, "nsi" sorting uses that sector's score so the
 *  table order matches the values it displays. */
export function sortRecords(records, field = "nsi", dir = -1, sector = "all") {
  const value = (r) => (field === "nsi" ? activeScore(r, sector) : r[field]);
  return [...records].sort((a, b) => {
    if (field === "nameEn" || field === "code") {
      return a[field].localeCompare(b[field]) * (dir > 0 ? 1 : -1);
    }
    const av = value(a), bv = value(b);
    if (av === null && bv === null) return a.code.localeCompare(b.code);
    if (av === null) return 1;
    if (bv === null) return -1;
    return (av - bv) * dir;
  });
}

export function parseHash(hash) {
  const state = { ...DEFAULT_STATE, classes: [] };
  try {
    const params = new URLSearchParams(String(hash || "").replace(/^#/, ""));
    const sector = params.get("sector");
    if (sector && SECTORS.includes(sector)) state.sector = sector;
    const classes = params.get("class");
    if (classes) {
      state.classes = classes.split(",")
        .map((c) => (c === "insufficient" ? "insufficient" : Number(c)))
        .filter((c) => c === "insufficient" || [1, 2, 3, 4, 5].includes(c));
    }
    if (params.get("view") === "table") state.view = "table";
    if (params.get("q")) state.search = params.get("q");
  } catch { /* invalid hash => defaults, no error */ }
  return state;
}

export function serializeHash(state) {
  const params = new URLSearchParams();
  if (state.sector !== "all") params.set("sector", state.sector);
  if (state.classes.length) params.set("class", state.classes.join(","));
  if (state.view === "table") params.set("view", "table");
  if (state.search) params.set("q", state.search);
  const s = params.toString();
  return s ? `#${s}` : "";
}
