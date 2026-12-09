import theme from "../../../../packages/ui/src/styles/theme.css" with {
  type: "text",
};

const DARK_TOKENS = /^\.dark \{([^}]+)\}/m;
const dark = DARK_TOKENS.exec(theme)?.[1] ?? "";

export const dashboardCss = `
${theme.replace(DARK_TOKENS, "")}
@media (prefers-color-scheme: dark) { :root { ${dark} } }
:root { color-scheme: light dark; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--background); color: var(--foreground); font: 14px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif; }
header { border-bottom: 1px solid var(--divider); }
header > div, main { width: min(1100px, calc(100% - 48px)); margin-inline: auto; }
header > div { min-height: 60px; display: flex; gap: 16px; justify-content: space-between; align-items: center; }
header span { font-weight: 650; }
header small { border-left: 1px solid var(--divider); padding-left: 12px; margin-left: 12px; color: var(--muted-foreground); font-size: inherit; font-weight: 400; }
main { padding-block: 48px; }
h1, h2, p { margin: 0; }
h1 { font-size: 28px; letter-spacing: -.035em; line-height: 1.2; margin-bottom: 16px; }
h2 { font-size: 17px; letter-spacing: -.02em; }
section + section { margin-top: 40px; }
dl { margin: 0; }
.overview { display: grid; grid-template-columns: repeat(auto-fit, minmax(185px, 1fr)); gap: 12px; margin-top: 20px; }
.overview div { background: var(--card); border: 1px solid var(--divider); border-radius: var(--radius); padding: 18px; }
dt, .date, .missing { color: var(--muted-foreground); }
dd { margin: 0; font-variant-numeric: tabular-nums; }
.overview dd { margin-top: 8px; font-size: 28px; font-weight: 600; letter-spacing: -.03em; }
.overview .missing { font-size: 15px; font-weight: 500; }
.section-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 12px; }
.table { background: var(--card); border: 1px solid var(--divider); border-radius: var(--radius); overflow: auto; }
table { width: 100%; min-width: 935px; border-collapse: collapse; text-align: right; }
thead { background: var(--muted); }
th, td { border-bottom: 1px solid var(--divider); padding: 13px 12px; }
thead th { color: var(--muted-foreground); font-size: 12px; font-weight: 550; }
th:first-child { text-align: left; }
tbody th { font-family: ui-monospace, monospace; font-size: 12px; font-weight: 500; }
td { font-variant-numeric: tabular-nums; }
tbody tr:last-child > * { border-bottom: 0; }
.empty { padding: 20px; }
nav { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }
form { margin: 0; }
.control { display: inline-block; border: 1px solid var(--divider); border-radius: var(--radius); padding: 6px 12px; background: var(--control); color: var(--foreground); font: inherit; font-weight: 550; text-decoration: none; cursor: pointer; }
.control:hover { background: var(--accent); }
.control:focus-visible { outline: 2px solid var(--foreground); outline-offset: 2px; }
.primary { background: var(--primary); border-color: transparent; color: var(--primary-foreground); }
.primary:hover { background: var(--primary); opacity: .9; }
.sign-in { margin-top: clamp(50px, 15vh, 180px); width: min(390px, 100%); margin-inline: auto; padding: 28px; border: 1px solid var(--divider); border-radius: var(--radius); background: var(--card); }
.sign-in p { margin-bottom: 12px; }
@media (max-width: 520px) { main { padding-block: 28px; } header > div, main { width: calc(100% - 32px); } }
`;
