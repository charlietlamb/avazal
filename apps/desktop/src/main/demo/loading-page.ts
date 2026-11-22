const STYLE = `
:root { color-scheme: dark; }
* { box-sizing: border-box; margin: 0; }
body {
  height: 100vh; padding: 28px 28px 24px; display: flex; flex-direction: column; gap: 20px;
  background: #141415; color: #ececee; -webkit-app-region: drag; user-select: none;
  font: 13px/20px -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
  -webkit-font-smoothing: antialiased;
}
header { display: flex; align-items: center; gap: 12px; }
header img { width: 44px; height: 44px; margin: -4px; }
h1 { font-size: 15px; line-height: 20px; font-weight: 600; letter-spacing: -0.01em; }
header p { font-size: 12px; line-height: 16px; color: #8a8a8f; }
ol { list-style: none; padding: 4px 0; border-radius: 10px; background: #1c1c1e; box-shadow: inset 0 0 0 1px rgb(255 255 255 / 8%); }
li { display: flex; align-items: center; gap: 10px; height: 32px; padding: 0 12px; color: #6a6a6c; }
li[data-status=active] { color: #ececee; }
li[data-status=done] { color: #a8a8ad; }
.glyph { width: 16px; height: 16px; display: grid; place-items: center; flex: none; }
.dot { width: 5px; height: 5px; border-radius: 9999px; background: #3f3f46; }
.spin { width: 12px; height: 12px; border-radius: 9999px; border: 1.5px solid rgb(255 255 255 / 14%); border-top-color: #ececee; animation: spin 0.8s linear infinite; }
@keyframes spin { to { transform: rotate(1turn); } }
.check { color: #34d399; }
.problem { display: flex; flex-direction: column; gap: 4px; }
.problem h2 { font-size: 13px; line-height: 20px; font-weight: 600; }
.problem p { font-size: 12px; line-height: 16px; color: #a8a8ad; }
pre { margin-top: 8px; padding: 8px 10px; max-height: 92px; overflow: auto; border-radius: 8px; background: #1c1c1e; box-shadow: inset 0 0 0 1px rgb(255 255 255 / 8%); color: #8a8a8f; font: 11px/16px "Geist Mono Variable", ui-monospace, monospace; white-space: pre-wrap; user-select: text; -webkit-app-region: no-drag; }
pre:empty { display: none; }
.actions { margin-top: auto; display: flex; justify-content: flex-end; gap: 8px; -webkit-app-region: no-drag; }
button { height: 28px; padding: 0 12px; border: 0; border-radius: 6px; font: inherit; cursor: default; }
.line { background: transparent; color: #b4b4b7; box-shadow: inset 0 0 0 1px rgb(255 255 255 / 14%); }
.line:hover { background: rgb(255 255 255 / 4%); }
.brand { background: #1200ff; color: #ffffff; }
[hidden] { display: none !important; }
`;

const CHECK =
  '<svg class="check" width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="M3.5 8.5l3 3 6-7" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const SCRIPT = `
const $ = (id) => document.getElementById(id);
const glyph = (status) => {
  const box = document.createElement("span");
  box.className = "glyph";
  if (status === "done") box.innerHTML = ${JSON.stringify(CHECK)};
  else box.append(Object.assign(document.createElement("span"), { className: status === "active" ? "spin" : "dot" }));
  return box;
};
const render = (state) => {
  document.title = state.title;
  $("title").textContent = state.title;
  $("steps").hidden = state.problem !== null;
  $("steps").replaceChildren(...state.steps.map((step) => {
    const row = document.createElement("li");
    row.dataset.status = step.status;
    row.append(glyph(step.status), step.label);
    return row;
  }));
  $("problem").hidden = state.problem === null;
  $("actions").hidden = state.problem === null;
  if (state.problem) {
    $("problem-title").textContent = state.problem.title;
    $("problem-fix").textContent = state.problem.fix;
    $("problem-detail").textContent = state.problem.detail;
    $("dismiss").textContent = state.dismiss;
  }
};
avazalDemo.onState(render);
$("retry").onclick = () => avazalDemo.run("retry");
$("dismiss").onclick = () => avazalDemo.run("dismiss");
`;

export const loadingPage = (iconDataUrl: string) => `<!doctype html>
<html><head><meta charset="utf-8"><title>Avazal Demo</title><style>${STYLE}</style></head>
<body>
<header><img src="${iconDataUrl}" alt=""><div><h1>Avazal Demo</h1><p id="title"></p></div></header>
<ol id="steps"></ol>
<section id="problem" class="problem" hidden><h2 id="problem-title"></h2><p id="problem-fix"></p><pre id="problem-detail"></pre></section>
<div id="actions" class="actions" hidden><button id="dismiss" class="line"></button><button id="retry" class="brand">Try again</button></div>
<script>${SCRIPT}</script>
</body></html>`;
