import { demoPage } from "./demo-page";

export const CONTROLS_HEADER_HEIGHT = 124;

const STYLE = `
body { display: flex; flex-direction: column; }
header { height: ${CONTROLS_HEADER_HEIGHT}px; flex: none; padding: 32px 16px 16px; display: flex; flex-direction: column; gap: 12px; box-shadow: inset 0 -1px 0 var(--border); -webkit-app-region: drag; }
.title { display: flex; align-items: center; gap: 10px; height: 28px; }
.title img { width: 28px; height: 28px; margin: -2px; }
.title h1 { flex: 1; }
.status { display: inline-flex; align-items: center; gap: 6px; height: 24px; padding: 0 8px; border-radius: 6px; background: var(--alpha-4); color: var(--ink-secondary); font-size: 12px; line-height: 16px; }
.status i { width: 6px; height: 6px; border-radius: 9999px; background: var(--ink-ghost); }
.status[data-tone=good] i { background: var(--success); }
.status[data-tone=busy] i { background: var(--warning); }
.status[data-tone=bad] i { background: var(--destructive); }
.actions { display: flex; gap: 8px; }
.actions button { flex: 1; display: inline-flex; align-items: center; justify-content: center; gap: 8px; }
kbd { font: inherit; font-size: 11px; opacity: 0.64; }
main { flex: 1; display: grid; place-items: center; padding: 24px; }
.empty { max-width: 248px; display: flex; flex-direction: column; align-items: center; gap: 4px; text-align: center; }
.empty svg { margin-bottom: 8px; color: var(--ink-subtle); }
.empty h2 { font-size: 13px; line-height: 20px; font-weight: 500; }
.empty p { font-size: 12px; line-height: 16px; color: var(--ink-faint); }
.checking { display: flex; align-items: center; gap: 8px; color: var(--ink-faint); font-size: 12px; }
`;

const BOLT =
  '<svg width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="M11 2.5 4.5 11h5l-1 6.5L15.5 9h-5l.5-6.5Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>';

const STATUS = {
  starting: ["Starting", "busy"],
  running: ["Running", "good"],
  resetting: ["Resetting", "busy"],
  stopping: ["Stopping", "busy"],
  down: ["Not running", "bad"],
};

const SCRIPT = `
const STATUS = ${JSON.stringify(STATUS)};
avazalDemo.onState((state) => {
  const [label, tone] = STATUS[state.status];
  $("status-label").textContent = label;
  $("status").dataset.tone = tone;
  $("reset").disabled = state.busy;
  $("reseed").disabled = state.busy;
  $("checking").hidden = state.panel !== "checking";
  $("empty").hidden = state.panel !== "missing";
});
$("reset").onclick = () => avazalDemo.run("reset");
$("reseed").onclick = () => avazalDemo.run("reseed");
`;

export const controlsPage = (iconDataUrl: string) =>
  demoPage({
    title: "Demo controls",
    style: STYLE,
    body: `<header>
<div class="title"><img src="${iconDataUrl}" alt=""><h1>Demo controls</h1><span id="status" class="status"><i></i><span id="status-label">Starting</span></span></div>
<div class="actions"><button id="reset" class="brand">Reset demo <kbd>⌘⇧R</kbd></button><button id="reseed" class="line">Fresh dates</button></div>
</header>
<main>
<div id="checking" class="checking"><span class="spin"></span>Looking for live triggers</div>
<div id="empty" class="empty" hidden>${BOLT}<h2>Live triggers are coming</h2><p>The trigger panel will appear here. Until then, fire messages and scenarios from the Demo menu: Next Message is ⌘⇧N.</p></div>
</main>`,
    script: SCRIPT,
  });
