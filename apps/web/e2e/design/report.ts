import { mkdirSync, writeFileSync } from "node:fs";
import { readArtboards, type SpecBox } from "./artboards";
import { type ArtboardResult, collectResults, RESULTS_DIR } from "./results";

const REFERENCE_FROM_REPORT = "../../e2e/design/";
const PERCENT = 100;
const DECIMALS = 2;

const escapeHtml = (value: string): string =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const percent = (ratio: number | undefined): string =>
  ratio === undefined ? "–" : `${(ratio * PERCENT).toFixed(DECIMALS)}%`;

const box = (value: SpecBox | null): string =>
  value === null
    ? "missing"
    : `${value.x}, ${value.y} · ${value.width}×${value.height}`;

const mismatchTable = (result: ArtboardResult): string => {
  const rows = [
    ...result.boxMismatches.map(
      (mismatch) =>
        `<tr><td>${escapeHtml(mismatch.key)}[${mismatch.index}]</td><td>box</td><td>${box(mismatch.expected)}</td><td>${box(mismatch.actual)}</td></tr>`
    ),
    ...result.styleMismatches.map(
      (mismatch) =>
        `<tr><td>${escapeHtml(mismatch.key)}[${mismatch.index}]</td><td>${escapeHtml(mismatch.property)}</td><td>${escapeHtml(mismatch.expected)}</td><td>${escapeHtml(mismatch.actual)}</td></tr>`
    ),
  ];
  if (rows.length === 0) {
    return '<p class="quiet">No box or style mismatches.</p>';
  }
  return `<details><summary>${result.boxMismatches.length} box, ${result.styleMismatches.length} style mismatches</summary><div class="table-wrap"><table><thead><tr><th>Element</th><th>Property</th><th>Paper</th><th>App</th></tr></thead><tbody>${rows.join("")}</tbody></table></div></details>`;
};

const image = (src: string, label: string): string =>
  `<figure><a href="${escapeHtml(src)}"><img loading="lazy" src="${escapeHtml(src)}" alt="${escapeHtml(label)}"></a><figcaption>${label}</figcaption></figure>`;

const section = (result: ArtboardResult): string => {
  if (result.status === "skipped") {
    return `<section class="skipped"><h2>${escapeHtml(result.name)}</h2><p class="quiet">${escapeHtml(result.reason ?? "Not yet designed")}</p></section>`;
  }
  const extra =
    result.extra.length > 0
      ? `<p class="quiet">Extra app elements not in Paper: ${result.extra.map((entry) => `${escapeHtml(entry.key)}[${entry.index}]`).join(", ")}</p>`
      : "";
  const reason = result.reason
    ? `<p class="bad">${escapeHtml(result.reason)}</p>`
    : "";
  const dark = result.dark
    ? ""
    : '<p class="bad">Dark theme was not applied.</p>';
  return `<section class="${result.status}">
  <h2>${escapeHtml(result.name)} <span class="badge">${result.status}</span></h2>
  <p class="quiet"><code>${escapeHtml(result.url)}</code></p>
  <dl>
    <div><dt>Outside text (gate ≤ 0.50%)</dt><dd>${percent(result.pixels?.outsideRatio)}</dd></div>
    <div><dt>Inside text (advisory)</dt><dd>${percent(result.pixels?.insideRatio)}</dd></div>
    <div><dt>Box mismatches</dt><dd>${result.boxMismatches.length}</dd></div>
    <div><dt>Style mismatches</dt><dd>${result.styleMismatches.length}</dd></div>
  </dl>
  ${dark}
  ${reason}
  <div class="images">
    ${image(`${REFERENCE_FROM_REPORT}${result.slug}@2x.png`, "Paper")}
    ${image(`${result.slug}.png`, "App")}
    ${image(`${result.slug}.diff.png`, "Diff")}
  </div>
  ${mismatchTable(result)}
  ${extra}
</section>`;
};

const summaryRow = (result: ArtboardResult): string =>
  `<tr class="${result.status}"><td><a href="#${result.slug}">${escapeHtml(result.name)}</a></td><td>${result.status}</td><td>${percent(result.pixels?.outsideRatio)}</td><td>${percent(result.pixels?.insideRatio)}</td><td>${result.status === "skipped" ? "–" : result.boxMismatches.length}</td><td>${result.status === "skipped" ? "–" : result.styleMismatches.length}</td></tr>`;

const STYLE = `
:root { color-scheme: dark; --bg: #111113; --ink: #e4e4e7; --quiet: #a1a1aa; --line: #ffffff1a; --pass: #4ade80; --fail: #f87171; }
body { margin: 0; padding: 24px 16px; background: var(--bg); color: var(--ink); font: 14px/1.5 system-ui, sans-serif; }
main { max-width: 1400px; margin: 0 auto; }
h1 { font-size: 20px; margin: 0 0 16px; }
h2 { font-size: 16px; margin: 0 0 4px; }
table { border-collapse: collapse; width: 100%; font-variant-numeric: tabular-nums; }
th, td { text-align: left; padding: 4px 8px; border-bottom: 1px solid var(--line); vertical-align: top; }
section { border-top: 1px solid var(--line); padding: 24px 0; scroll-margin-top: 16px; }
.quiet { color: var(--quiet); }
.bad { color: var(--fail); }
.badge { font-size: 12px; padding: 1px 6px; border-radius: 4px; background: var(--line); }
.pass .badge, tr.pass td:nth-child(2) { color: var(--pass); }
.fail .badge, .error .badge, tr.fail td:nth-child(2), tr.error td:nth-child(2) { color: var(--fail); }
dl { display: flex; flex-wrap: wrap; gap: 24px; margin: 8px 0; }
dt { color: var(--quiet); font-size: 12px; }
dd { margin: 0; font-size: 16px; font-variant-numeric: tabular-nums; }
.images { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 12px; margin: 12px 0; }
figure { margin: 0; }
img { width: 100%; height: auto; border: 1px solid var(--line); border-radius: 4px; }
figcaption { color: var(--quiet); font-size: 12px; }
details { margin-top: 8px; }
.table-wrap { overflow-x: auto; }
`;

export const writeReport = (): string => {
  mkdirSync(RESULTS_DIR, { recursive: true });
  const results = collectResults(readArtboards());
  const passed = results.filter((result) => result.status === "pass").length;
  const gated = results.filter((result) => result.status !== "skipped").length;
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Design parity</title>
<style>${STYLE}</style>
</head>
<body>
<main>
<h1>Design parity · ${passed} of ${gated} pass</h1>
<div class="table-wrap"><table>
<thead><tr><th>Artboard</th><th>Status</th><th>Outside text</th><th>Inside text</th><th>Boxes</th><th>Styles</th></tr></thead>
<tbody>${results.map(summaryRow).join("")}</tbody>
</table></div>
${results.map((result) => section(result).replace("<section", `<section id="${result.slug}"`)).join("\n")}
</main>
</body>
</html>
`;
  const reportPath = `${RESULTS_DIR}index.html`;
  writeFileSync(reportPath, html);
  return reportPath;
};

if (import.meta.main) {
  console.log(writeReport());
}
