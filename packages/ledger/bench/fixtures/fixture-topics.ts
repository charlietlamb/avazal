export const topics = [
  {
    component: "checkout",
    issue: "checkout timeout during payment authorization",
    cue: "the retry exhausts the request budget before the gateway returns",
    fix: "share the retry budget with the parent request",
  },
  {
    component: "scheduler",
    issue: "missed schedules after a worker restart",
    cue: "the lease is reclaimed after the reminder is already due",
    fix: "requeue expired leases without moving the due date",
  },
  {
    component: "search",
    issue: "stale search results after editing a workspace document",
    cue: "the indexer acknowledges the previous revision on reconnect",
    fix: "persist the last acknowledged revision before polling",
  },
  {
    component: "billing",
    issue: "rounding drift on usage invoice exports",
    cue: "the summary rounds before invoices are grouped per tenant",
    fix: "round each currency total only at the reporting boundary",
  },
  {
    component: "notifications",
    issue: "duplicate notifications for an updated assignment",
    cue: "the notifier treats a retry as a separate assignment",
    fix: "key delivery attempts on the assignment revision",
  },
  {
    component: "analytics",
    issue: "delayed analytics rollups near midnight UTC",
    cue: "the job abandons its cursor when the window crosses midnight",
    fix: "resume at the persisted rollup cursor",
  },
  {
    component: "auth",
    issue: "intermittent sign-in errors after refreshing a session",
    cue: "two browser tabs race to refresh the same session",
    fix: "keep the previous session valid during refresh",
  },
  {
    component: "inbox",
    issue: "missing previews for an archived conversation",
    cue: "archiving clears the latest message pointer on older threads",
    fix: "keep the last visible message in the archive response",
  },
] as const;

export type FixtureTopic = (typeof topics)[number];

export const pick = <const Entries extends readonly [unknown, ...unknown[]]>(
  entries: Entries,
  index: number
): Entries[number] => entries[index % entries.length] ?? entries[0];

export const fixtureTicket = (org: number, number: number, code = "LDG") =>
  `${code}${(org + 10).toString(36).toUpperCase()}-${number}`;

export const MINUTE = 60_000;
export const DAY = 24 * 60 * MINUTE;
