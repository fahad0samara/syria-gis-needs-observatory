// Detail panel: component breakdown (raw, normalized, weight, contribution),
// service gaps, completeness. Every score re-derivable by hand.
// SYNTHETIC DEMO DATA.
import { COMPONENTS, SERVICES } from "./config.js";
import { classLabel } from "./severity.js";
import { esc } from "./map.js";

const bar = (pct, label) => pct === null
  ? `<span class="bar-track" aria-hidden="true"></span> —`
  : `<span class="bar-track"><span class="bar-fill" style="width:${Math.max(0, Math.min(100, pct))}%"></span></span> ${label}`;

export function renderDetail(record, sector = "all") {
  if (!record) return `<p>Select a governorate tile or table row to see its breakdown.</p>`;
  const heading = `${esc(record.nameEn)} <span lang="ar" dir="rtl">${esc(record.nameAr)}</span> (${record.code})`;
  const summary = record.nsi === null
    ? `<p><strong>Insufficient data</strong> — NSI not computed (completeness ${Math.round(record.completeness * 100)}%, ${record.componentsPresent}/6 components; minimum 70% and 4/6). Missing components are never imputed.</p>`
    : `<p><strong>NSI ${record.nsi.toFixed(1)}</strong> — class ${record.severityClass} ${classLabel(record.severityClass)}${record.partial ? " ◐ partial data" : ""}. Completeness ${Math.round(record.completeness * 100)}% (${record.componentsPresent}/6 components). Contributions are rounded by largest remainder so they sum exactly to the NSI.</p>`;
  const compRows = COMPONENTS.map((c) => {
    const raw = record.components[c.key];
    const norm = record.normalized[c.key];
    const contrib = record.contributions[c.key];
    return `<tr><th scope="row">${esc(c.label)}</th>
      <td>${raw === null ? "missing" : raw}${record.clipped[c.key] ? " (clipped to bounds)" : ""}</td>
      <td>${bar(norm, norm === null ? "" : norm.toFixed(1))}</td>
      <td>${c.weight.toFixed(2)}</td>
      <td>${contrib === null ? "—" : contrib.toFixed(1)}</td></tr>`;
  }).join("");
  const gapRows = SERVICES.map((s) => {
    const g = record.gaps[s.key];
    const gapPct = g.gapRatio === null ? null : Math.round(g.gapRatio * 100);
    return `<tr><th scope="row">${esc(s.label)}</th>
      <td>${g.facilities === null ? "missing" : g.facilities}</td>
      <td>${g.coveragePer10k === null ? "—" : g.coveragePer10k.toFixed(2)}</td>
      <td>${s.targetPer10k.toFixed(1)}</td>
      <td>${bar(gapPct, gapPct === null ? "" : `${gapPct}% gap`)}</td></tr>`;
  }).join("");
  const focusNote = sector === "all" ? ""
    : `<p class="note">Map/table are focused on the ${esc(COMPONENTS.find((c) => c.key === sector).label)} component (${record.normalized[sector] === null ? "missing — insufficient data for this component" : `normalized ${record.normalized[sector].toFixed(1)}`}); this panel always shows the full NSI breakdown.</p>`;
  return `<h3>${heading}</h3>${focusNote}${summary}
    <p class="note">Synthetic population (demo): ${record.populationSynthetic.toLocaleString("en-US")} · Demo dataset date: ${record.updatedDemo} · All values synthetic.</p>
    <h4>Component breakdown</h4>
    <div class="table-scroll"><table>
      <caption>Raw synthetic value, normalized 0–100, weight, contribution to NSI</caption>
      <thead><tr><th scope="col">Component</th><th scope="col">Raw</th><th scope="col">Normalized</th><th scope="col">Weight</th><th scope="col">Contribution</th></tr></thead>
      <tbody>${compRows}</tbody></table></div>
    <h4>Service coverage gaps</h4>
    <p class="note">Targets are illustrative demo benchmarks per 10k population, not Sphere/WHO standards. Gaps are a companion view and do not feed the NSI (no double-counting).</p>
    <div class="table-scroll"><table>
      <caption>Synthetic facility counts, coverage per 10k, demo target, gap</caption>
      <thead><tr><th scope="col">Service</th><th scope="col">Facilities (synthetic)</th><th scope="col">Per 10k</th><th scope="col">Target/10k</th><th scope="col">Gap</th></tr></thead>
      <tbody>${gapRows}</tbody></table></div>`;
}
