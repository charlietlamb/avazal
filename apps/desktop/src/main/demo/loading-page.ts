import { demoPage } from "./demo-page";

const STYLE = `
body { padding: 28px 28px 24px; display: flex; flex-direction: column; gap: 20px; -webkit-app-region: drag; }
header { display: flex; align-items: center; gap: 12px; }
header img { width: 44px; height: 44px; margin: -4px; }
header p { font-size: 12px; line-height: 16px; color: var(--ink-faint); }
ol { list-style: none; padding: 4px 0; border-radius: 10px; background: var(--raised); box-shadow: inset 0 0 0 1px var(--border); }
li { display: flex; align-items: center; gap: 10px; height: 32px; padding: 0 12px; color: var(--ink-subtle); }
li[data-status=active] { color: var(--ink); }
li[data-status=done] { color: var(--ink-muted); }
.glyph { width: 16px; height: 16px; display: grid; place-items: center; flex: none; }
.dot { width: 5px; height: 5px; border-radius: 9999px; background: var(--ink-ghost); }
.check { color: var(--success); }
.problem { display: flex; flex-direction: column; gap: 4px; }
.problem h2 { font-size: 13px; line-height: 20px; font-weight: 600; }
.problem p { font-size: 12px; line-height: 16px; color: var(--ink-muted); }
pre { margin-top: 8px; padding: 8px 10px; max-height: 92px; overflow: auto; border-radius: 8px; background: var(--raised); box-shadow: inset 0 0 0 1px var(--border); color: var(--ink-faint); font: 11px/16px "Geist Mono Variable", ui-monospace, monospace; white-space: pre-wrap; user-select: text; -webkit-app-region: no-drag; }
pre:empty { display: none; }
.actions { margin-top: auto; display: flex; justify-content: flex-end; gap: 8px; }
`;

const CHECK =
  '<svg class="check" width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="M3.5 8.5l3 3 6-7" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const SCRIPT = `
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

export const loadingPage = (iconDataUrl: string) =>
  demoPage({
    title: "Avazal Demo",
    style: STYLE,
    body: `<header><img src="${iconDataUrl}" alt=""><div><h1>Avazal Demo</h1><p id="title"></p></div></header>
<ol id="steps"></ol>
<section id="problem" class="problem" hidden><h2 id="problem-title"></h2><p id="problem-fix"></p><pre id="problem-detail"></pre></section>
<div id="actions" class="actions" hidden><button id="dismiss" class="line"></button><button id="retry" class="brand">Try again</button></div>`,
    script: SCRIPT,
  });
