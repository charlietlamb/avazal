import { fixturePng } from "./fixture-png";

export const screenshotPng = (
  width: number,
  height: number,
  rgb: readonly [number, number, number]
) =>
  fixturePng(width, height, (_, y) =>
    y < height / 8 ? rgb : [244, 244, 246]
  ).toString("base64");

export const PDF = Buffer.from(
  [
    "%PDF-1.4",
    "1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj",
    "2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj",
    "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 144]>>endobj",
    "trailer<</Root 1 0 R>>",
    "%%EOF",
  ].join("\n")
).toString("base64");

export const PROBE_PAGE = `<!doctype html>
<html><head><style>body{font:14px system-ui;margin:24px;color:#17171a}</style></head>
<body><h1>Pricing page preview</h1><pre id="probe">probing</pre><pre id="network">pending</pre>
<script>
const result = {};
try { result.cookie = document.cookie === "" ? "empty" : "read"; } catch { result.cookie = "blocked"; }
try { result.storage = localStorage.getItem("e2e-secret") ?? "empty"; } catch { result.storage = "blocked"; }
try { result.parent = String(parent.document.cookie); } catch { result.parent = "blocked"; }
result.origin = String(self.origin);
document.getElementById("probe").textContent = JSON.stringify(result);
fetch("/v1/agents/runs", { credentials: "include" })
  .then(() => { document.getElementById("network").textContent = "reached"; })
  .catch(() => { document.getElementById("network").textContent = "blocked"; });
</script></body></html>`;

export const REPORT = `# Pricing page · accessibility

Checked at 1440 and 390 wide with axe and keyboard only. Two issues remain, both in the tier cards.

## Findings

- **Serious:** the slider has no accessible name
- **Minor:** the /mo suffix contrast is 3.9:1
`;

export const base64 = (text: string) => Buffer.from(text).toString("base64");
