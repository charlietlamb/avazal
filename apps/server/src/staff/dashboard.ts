import {
  type StaffMetrics,
  WINDOW_DAYS,
  type Workspace,
} from "./metrics-schema";

const counts = new Intl.NumberFormat("en-US");
const dates = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const count = (value: number | null) =>
  value === null
    ? '<span class="missing">Unavailable</span>'
    : counts.format(value);

const columns = [
  ["members", "Members"],
  ["providers", "Slack / GitHub providers"],
  ["active", "Active installs"],
  ["channels", "Recording channels"],
  ["repositories", "Recording repositories"],
  ["messages", "Captured messages"],
  ["externalEvents", "External events (milestones)"],
  ["inboxCreated", "Shared Inbox items created"],
  ["inboxMarkedDone", "New shared Inbox items currently marked done"],
  ["notifications", "Recorded successful trigger sends to recording channels"],
] as const satisfies readonly (readonly [
  keyof Omit<Workspace, "id">,
  string,
])[];

const layout = (title: string, content: string, signedIn = false) =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} · Avazal Staff</title><link rel="stylesheet" href="/staff/style.css"></head>
<body><header><div><span>Avazal<small>Staff</small></span>${
    signedIn
      ? '<form action="/staff/sign-out" method="post"><button class="control" type="submit">Sign out</button></form>'
      : ""
  }</div></header><main>${content}</main></body></html>`;

const stat = (label: string, value: number | null) =>
  `<div><dt>${label}</dt><dd>${count(value)}</dd></div>`;

const workspaceTable = (workspaces: readonly Workspace[]) =>
  workspaces.length === 0
    ? '<p class="empty">No workspaces on this page.</p>'
    : `<table aria-label="Workspaces"><thead><tr><th scope="col">Workspace ID</th>${columns
        .map(([, label]) => `<th scope="col">${label}</th>`)
        .join("")}</tr></thead><tbody>${workspaces
        .map(
          (workspace) =>
            `<tr><th scope="row">${workspace.id}</th>${columns
              .map(([key]) => `<td>${count(workspace[key])}</td>`)
              .join("")}</tr>`
        )
        .join("")}</tbody></table>`;

export const dashboard = (
  { overview, window, workspaces, next }: StaffMetrics,
  paged: boolean
) =>
  layout(
    "Overview",
    `<section><h1>Overview</h1><dl class="overview">
    ${stat("Workspaces", overview.workspaces)}
    ${stat("Distinct workspace members", overview.users)}
    ${stat(`Shared work milestones · ${WINDOW_DAYS} days`, overview.milestones)}
    </dl></section>
    <section aria-labelledby="workspaces-heading">
      <div class="section-head"><h2 id="workspaces-heading">Workspaces</h2>
      <span class="date">${dates.formatRange(window.start, new Date(window.end.getTime() - 1))} (UTC)</span></div>
      <div class="table" tabindex="0">${workspaceTable(workspaces)}</div>
      ${
        paged || next
          ? `<nav aria-label="Workspace pages">
        ${paged ? '<a class="control" href="/">First page</a>' : ""}
        ${next ? `<a class="control" href="/?page=${encodeURIComponent(next)}">Next page</a>` : ""}
      </nav>`
          : ""
      }
    </section>`,
    true
  );

export const signIn = (denied: boolean) =>
  layout(
    "Staff sign-in",
    `<section class="sign-in"><h1>Staff sign-in</h1>
    ${denied ? '<p role="alert">Staff access was not granted.</p>' : ""}
    <form action="/staff/sign-in" method="post"><button class="control primary" type="submit">Continue with Google</button></form></section>`
  );

export const unavailable = () =>
  layout("Dashboard unavailable", "<h1>Dashboard unavailable</h1>", true);
