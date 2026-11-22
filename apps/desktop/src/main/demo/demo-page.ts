const BASE_STYLE = `
:root {
  color-scheme: dark;
  --panel: #141415; --raised: #1c1c1e; --ink: #ececee; --ink-secondary: #b4b4b7; --ink-muted: #a8a8ad;
  --ink-faint: #8a8a8f; --ink-subtle: #6a6a6c; --ink-ghost: #3f3f46; --border: rgb(255 255 255 / 8%);
  --line-strong: rgb(255 255 255 / 14%); --alpha-4: rgb(255 255 255 / 4%); --brand: #1200ff;
  --success: #34d399; --warning: #fbbf24; --destructive: oklch(0.704 0.191 22.216);
}
* { box-sizing: border-box; margin: 0; }
body {
  height: 100vh; background: var(--panel); color: var(--ink); user-select: none;
  font: 13px/20px -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
  -webkit-font-smoothing: antialiased;
}
h1 { font-size: 15px; line-height: 20px; font-weight: 600; letter-spacing: -0.01em; }
button { height: 28px; padding: 0 12px; border: 0; border-radius: 6px; font: inherit; cursor: default; -webkit-app-region: no-drag; }
button:disabled { opacity: 0.5; }
.line { background: transparent; color: var(--ink-secondary); box-shadow: inset 0 0 0 1px var(--line-strong); }
.line:not(:disabled):hover { background: var(--alpha-4); }
.brand { background: var(--brand); color: #ffffff; }
.spin { width: 12px; height: 12px; border-radius: 9999px; border: 1.5px solid var(--line-strong); border-top-color: var(--ink); animation: spin 0.8s linear infinite; }
@keyframes spin { to { transform: rotate(1turn); } }
[hidden] { display: none !important; }
`;

export const demoPage = ({
  title,
  style,
  body,
  script,
}: {
  readonly title: string;
  readonly style: string;
  readonly body: string;
  readonly script: string;
}) => `<!doctype html>
<html><head><meta charset="utf-8"><title>${title}</title><style>${BASE_STYLE}${style}</style></head>
<body>${body}<script>const $ = (id) => document.getElementById(id);${script}</script></body></html>`;
