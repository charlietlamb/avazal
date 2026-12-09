export const REPO = "avazal/core";

export interface Member {
  readonly github: string;
  readonly linear: string;
  readonly name: string;
  readonly person: string;
  readonly slack: string;
}

const member = (name: string, slack: string, github: string): Member => ({
  name,
  person: `per_${name.toLowerCase()}`,
  slack,
  github,
  linear: `lin-user-${name.toLowerCase()}`,
});

export const cast = {
  charlie: member("Charlie", "U07CHARLIE", "charlietlamb"),
  maya: member("Maya", "U07MAYA", "maya-avazal"),
  dan: member("Dan", "U07DAN", "dan-builds"),
  ines: member("Ines", "U07INES", "ines-avazal"),
  priya: member("Priya", "U07PRIYA", "priya-k"),
} as const;

export type Who = keyof typeof cast;

export const everyone = Object.keys(cast) as readonly Who[];

export const channels = {
  support: { id: "C07SUPPORT", name: "support", topic: "Customer issues" },
  eng: { id: "C07ENG", name: "eng", topic: "Engineering" },
  sales: { id: "C07SALES", name: "sales", topic: "Deals and renewals" },
  shipped: { id: "C07SHIPPED", name: "shipped", topic: "Merges and deploys" },
} as const;

export type Channel = keyof typeof channels;

export const issues = {
  globex: { key: "ENG-409", title: "Globex CSV export drops rows" },
  acme: { key: "ENG-412", title: "Acme webhook retries back off forever" },
  northwind: { key: "ENG-418", title: "Northwind SOC 2 report" },
  halcyon: { key: "ENG-415", title: "Halcyon SSO renewal" },
  paging: { key: "ENG-421", title: "Export paging cursor overflows" },
  hooli: { key: "ENG-424", title: "Hooli calendar sync duplicates events" },
  initech: { key: "ENG-427", title: "Initech invoice totals round wrong" },
  umbrella: { key: "ENG-430", title: "Umbrella dashboard loads blank" },
  search: { key: "ENG-433", title: "Add workspace search filters" },
  billing: { key: "ENG-436", title: "Restore invoice downloads" },
} as const;

export type Issue = keyof typeof issues;

export const pulls = {
  exportFix: { number: 1187, title: "Fix Globex CSV export paging" },
  retries: { number: 1192, title: "Cap Acme webhook retry backoff" },
  sso: { number: 1196, title: "Rotate Halcyon SSO certificate" },
  pagingFix: { number: 1201, title: "Bound the export paging cursor" },
  dedupe: { number: 1205, title: "Dedupe Hooli recurring calendar events" },
  rounding: { number: 1209, title: "Round Initech invoice lines first" },
  archive: { number: 1213, title: "Add archive keyboard shortcut" },
  settings: { number: 1217, title: "Organize workspace settings" },
} as const;

export type Pull = keyof typeof pulls;
