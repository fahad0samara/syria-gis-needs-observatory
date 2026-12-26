// CSV export with disclaimer header rows. SYNTHETIC DEMO DATA.
// The two disclaimer lines are quoted single-field rows (parseable, not
// ragged); data consumers should skip the first two rows.
import { COMPONENTS, DISCLAIMER, COD_VERSION } from "./config.js";
import { classLabel } from "./severity.js";

const cell = (v) => {
  let s = v === null || v === undefined ? "" : String(v);
  // Neutralise spreadsheet formula injection in string cells.
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export { cell as csvCell };

export function toCSV(records) {
  const fields = ["code", "name_en", "name_ar",
    ...COMPONENTS.flatMap((c) => [`${c.key}_raw`, `${c.key}_normalized`]),
    "nsi", "severity_class", "severity_label", "completeness", "components_present", "partial", "updated_demo"];
  const quoted = (v) => `"${String(v).replace(/"/g, '""')}"`; // always single-field
  const lines = [
    quoted(`# ${DISCLAIMER}`),
    quoted(`# codVersion: ${COD_VERSION} (demo mapping — verify against official OCHA COD-AB before any real use)`),
    fields.map(cell).join(","),
  ];
  for (const r of [...records].sort((a, b) => a.code.localeCompare(b.code))) {
    const row = {
      code: r.code, name_en: r.nameEn, name_ar: r.nameAr,
      nsi: r.nsi === null ? "" : r.nsi.toFixed(1),
      severity_class: r.severityClass === null ? "insufficient-data" : r.severityClass,
      severity_label: classLabel(r.severityClass),
      completeness: r.completeness, components_present: r.componentsPresent,
      partial: r.partial ? "yes" : "no", updated_demo: r.updatedDemo,
    };
    for (const c of COMPONENTS) {
      row[`${c.key}_raw`] = r.components[c.key] ?? "";
      row[`${c.key}_normalized`] = r.normalized[c.key] ?? "";
    }
    lines.push(fields.map((f) => cell(row[f])).join(","));
  }
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}

export function downloadCSV(records) {
  const blob = new Blob([toCSV(records)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "syria-needs-observatory_SYNTHETIC-DEMO.csv";
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}
