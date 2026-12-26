// Data table — canonical text alternative to the map, same derived data.
// The score/class columns follow the active sector focus (NSI or one
// component), identical to the map and legend. Scores show 1 decimal so
// they can never contradict their class. SYNTHETIC DEMO DATA.
import { COMPONENTS } from "./config.js";
import { classify, classLabel } from "./severity.js";
import { sortRecords, activeScore } from "./filters.js";
import { esc } from "./map.js";

export function renderTable(records, state, sort = { field: "nsi", dir: -1 }) {
  const sorted = sortRecords(records, sort.field, sort.dir, state.sector);
  const arrow = (field) => (sort.field === field ? (sort.dir > 0 ? " ▲" : " ▼") : "");
  const ariaSort = (field) => (sort.field === field
    ? ` aria-sort="${sort.dir > 0 ? "ascending" : "descending"}"` : "");
  const focusLabel = state.sector === "all"
    ? "NSI"
    : `${COMPONENTS.find((c) => c.key === state.sector).label} (normalized)`;
  const head = `
    <th scope="col"${ariaSort("nameEn")}><button type="button" data-sort="nameEn">Governorate${arrow("nameEn")}</button></th>
    <th scope="col"${ariaSort("code")}><button type="button" data-sort="code">Code${arrow("code")}</button></th>
    ${COMPONENTS.map((c) => `<th scope="col">${esc(c.label)} (norm.)</th>`).join("")}
    <th scope="col"${ariaSort("nsi")}><button type="button" data-sort="nsi">${esc(focusLabel)}${arrow("nsi")}</button></th>
    <th scope="col">Class</th>
    <th scope="col"${ariaSort("completeness")}><button type="button" data-sort="completeness">Completeness${arrow("completeness")}</button></th>`;
  const body = sorted.map((r) => {
    const score = activeScore(r, state.sector);
    const cls = classify(score);
    const scoreText = score === null ? "—" : score.toFixed(1);
    const classText = cls === null ? "Insufficient data" : `${cls} · ${classLabel(cls)}`;
    return `<tr data-code="${r.code}">
      <th scope="row"><button type="button" class="row-select" data-code="${r.code}"
        aria-label="Select ${esc(r.nameEn)}, ${r.code}, ${score === null ? "insufficient data" : `${esc(focusLabel)} ${scoreText}, class ${classText}`}${r.partial && state.sector === "all" ? ", partial data" : ""}">${esc(r.nameEn)} <span lang="ar" dir="rtl">${esc(r.nameAr)}</span>${r.partial ? " ◐" : ""}</button></th>
      <td>${r.code}</td>
      ${COMPONENTS.map((c) => `<td>${r.normalized[c.key] === null ? "—" : r.normalized[c.key].toFixed(1)}</td>`).join("")}
      <td>${scoreText}</td>
      <td>${classText}</td>
      <td>${Math.round(r.completeness * 100)}% (${r.componentsPresent}/6)</td>
    </tr>`;
  }).join("");
  return `<div class="table-scroll"><table>
    <caption>Governorate needs severity — synthetic demo data, not real statistics. Showing ${esc(focusLabel)}; null scores (insufficient data) always sort last.</caption>
    <thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}
