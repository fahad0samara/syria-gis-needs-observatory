// SVG tile-grid choropleth. Tiles are keyboard-operable groups
// (role=button, tabindex=0); score + class label always shown so colour is
// never the sole encoding. Insufficient data = grey + diagonal hatch.
// SYNTHETIC DEMO DATA. Insufficient-data text sits on a solid backing
// plate over the hatch so glyphs never cross a cyan stripe (B5).
import { COLOURS } from "./config.js";
import { classify, classLabel } from "./severity.js";
import { activeScore, isDimmed } from "./filters.js";

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g,
  (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function tileAccessibleName(record, sector) {
  const score = activeScore(record, sector);
  if (score === null) return `${record.nameEn}, ${record.code}, insufficient data`;
  const cls = classify(score);
  const partial = sector === "all" && record.partial ? ", partial data" : "";
  return `${record.nameEn}, ${record.code}, severity ${score.toFixed(1)}, class ${cls} ${classLabel(cls)}${partial}`;
}

export function renderMap(records, state, selectedCode) {
  const cell = 118, gap = 8;
  const cols = Math.max(...records.map((r) => r.grid.col));
  const rows = Math.max(...records.map((r) => r.grid.row));
  const W = cols * (cell + gap), H = rows * (cell + gap);
  // Row-major reading order for Tab.
  const ordered = [...records].sort((a, b) => a.grid.row - b.grid.row || a.grid.col - b.grid.col);
  let svg = `<svg viewBox="0 0 ${W} ${H}" class="tile-map" role="group"
    aria-label="Tile-grid map of 14 Syrian governorates, schematic not to scale, boundaries not shown. Synthetic demo data.">
    <defs><pattern id="hatch" width="10" height="10" patternTransform="rotate(45)" patternUnits="userSpaceOnUse">
      <rect width="10" height="10" fill="${COLOURS.insufficient.fill}"/>
      <line x1="0" y1="0" x2="0" y2="10" stroke="#00E5FF" stroke-width="3"/>
    </pattern></defs>`;
  for (const r of ordered) {
    const x = (r.grid.col - 1) * (cell + gap), y = (r.grid.row - 1) * (cell + gap);
    const score = activeScore(r, state.sector);
    const cls = classify(score);
    const palette = cls === null ? COLOURS.insufficient : COLOURS[cls];
    const fill = cls === null ? "url(#hatch)" : palette.fill;
    const dimmed = isDimmed(r, state);
    const selected = r.code === selectedCode;
    const scoreText = score === null ? "—" : score.toFixed(1); // 1 decimal: never contradicts its class
    const classText = cls === null ? "Insufficient data" : `${cls} · ${classLabel(cls)}`;
    const partialBadge = state.sector === "all" && r.partial ? " ◐" : "";
    svg += `<g class="tile" role="button" tabindex="0" data-code="${r.code}"
      data-col="${r.grid.col}" data-row="${r.grid.row}"
      aria-label="${esc(tileAccessibleName(r, state.sector))}"
      aria-pressed="${selected}" opacity="${dimmed ? 0.35 : 1}">
      <rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="10" fill="${fill}"
        stroke="${selected ? "#00E5FF" : "rgba(234,242,250,.35)"}" stroke-width="${selected ? 4 : 1}"/>${cls === null ? `
      <rect class="tile-plate" x="${x + 7}" y="${y + 13}" width="${cell - 14}" height="${cell - 24}" rx="8"
        fill="${COLOURS.insufficient.fill}" fill-opacity="0.94" stroke="#00E5FF" stroke-opacity="0.55"/>` : ""}
      <text x="${x + cell / 2}" y="${y + 30}" text-anchor="middle" fill="${palette.text}" class="tile-name">${esc(r.nameEn)}</text>
      <text x="${x + cell / 2}" y="${y + 50}" text-anchor="middle" fill="${palette.text}" class="tile-code">${r.code}${partialBadge}</text>
      <text x="${x + cell / 2}" y="${y + 82}" text-anchor="middle" fill="${palette.text}" class="tile-score">${scoreText}</text>
      <text x="${x + cell / 2}" y="${y + 104}" text-anchor="middle" fill="${palette.text}" class="tile-class">${esc(classText)}</text>
      <title>${esc(r.nameEn)} (${r.code}) — ${esc(classText)}${score === null ? "" : `, score ${scoreText}`} · Synthetic demo data</title>
    </g>`;
  }
  return svg + "</svg>";
}

export function renderLegend(sectorLabel) {
  const items = [1, 2, 3, 4, 5].map((cls) => {
    const ranges = { 1: "0–<20", 2: "20–<40", 3: "40–<60", 4: "60–<80", 5: "80–100" };
    return `<span class="legend-item"><span class="swatch" style="background:${COLOURS[cls].fill}"></span>${cls} ${classLabel(cls)} (${ranges[cls]})</span>`;
  }).join(" ");
  return `<p class="legend"><strong>${esc(sectorLabel)}:</strong> ${items}
    <span class="legend-item"><span class="swatch hatch-swatch"></span>Insufficient data</span>
    <span class="legend-item">◐ partial data</span></p>`;
}
