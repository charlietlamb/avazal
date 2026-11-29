import { crc32, deflateSync } from "node:zlib";

const chunk = (type: string, data: Buffer) => {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
};

/* A flat phone-sized screenshot with a header band, so the set reads as screens. */
export const screenshotPng = (
  width: number,
  height: number,
  [red, green, blue]: readonly [number, number, number]
) => {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  const rows = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const band = y < height / 8;
    for (let x = 0; x < width; x += 1) {
      const at = y * (width * 3 + 1) + 1 + x * 3;
      rows[at] = band ? red : 244;
      rows[at + 1] = band ? green : 244;
      rows[at + 2] = band ? blue : 246;
    }
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ]).toString("base64");
};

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

/* Everything a page might try in order to reach Avazal, written into the page itself. */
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
