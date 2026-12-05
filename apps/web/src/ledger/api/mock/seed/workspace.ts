import type { ApiKey, ConnectedApp } from "@/ledger/api/contract/access";
import type {
  IdentitySuggestion,
  LinkedPerson,
} from "@/ledger/api/contract/person";
import type {
  Invite,
  Member,
  Usage,
  Workspace,
} from "@/ledger/api/contract/workspace";
import { at, minutesAgo } from "@/ledger/api/mock/clock";
import { charlie, dan, maya, priya, sam } from "@/ledger/api/mock/seed/people";

export const seedWorkspace = (): Workspace => ({
  id: "org_autumn",
  name: "Autumn",
  joinDomain: "autumn.dev",
  joinByDomain: true,
  logo: null,
});

export const seedMembers = (): Member[] => [
  { person: charlie, email: "charlie@autumn.dev", role: "owner" },
  { person: priya, email: "priya@autumn.dev", role: "admin" },
  { person: dan, email: "dan@autumn.dev", role: "member" },
  { person: maya, email: "maya@autumn.dev", role: "member" },
  { person: sam, email: "sam@autumn.dev", role: "member" },
];

export const seedViewer = (): Pick<Member, "person" | "role"> => ({
  person: charlie,
  role: "owner",
});

export const seedInvites = (): Invite[] => [
  { id: "inv_lena", email: "lena@autumn.dev", role: "member" },
];

const READ_ONLY = {
  events: "read",
  people: "read",
  triggers: "none",
  settings: "none",
} as const;

export const seedKeys = (): ApiKey[] => [
  {
    id: "key_claude_code",
    name: "Claude Code",
    prefix: "avk_live_7Qx2",
    access: READ_ONLY,
    createdAt: at(12, "10:00"),
    lastUsedAt: minutesAgo(120),
  },
  {
    id: "key_flight_control",
    name: "Flight Control",
    prefix: "avk_live_m3Lp",
    access: { ...READ_ONLY, events: "write" },
    createdAt: at(20, "10:00"),
    lastUsedAt: minutesAgo(5),
  },
  {
    id: "key_eval_runner",
    name: "Eval runner",
    prefix: "avk_live_Zr8d",
    access: READ_ONLY,
    createdAt: at(2, "10:00"),
  },
];

export const seedApps = (): ConnectedApp[] => [
  {
    id: "app_claude",
    kind: "claude",
    name: "Claude",
    access: READ_ONLY,
    lastUsedAt: minutesAgo(24 * 60),
  },
  {
    id: "app_cursor",
    kind: "cursor",
    name: "Cursor",
    access: READ_ONLY,
    lastUsedAt: minutesAgo(3 * 24 * 60),
  },
];

export const seedSuggestions = (): IdentitySuggestion[] => [
  {
    id: "sug_dokafor",
    account: { kind: "github", handle: "dokafor", key: "github:user:dokafor" },
    person: dan,
  },
  {
    id: "sug_sam",
    account: {
      kind: "linear",
      handle: "sam@autumn.dev",
      key: "linear:email:sam@autumn.dev",
    },
    person: sam,
  },
  {
    id: "sug_priya_acme",
    account: {
      kind: "github",
      handle: "priya-r-acme",
      key: "github:user:priya-r-acme",
    },
    person: priya,
  },
];

export const seedLinked = (): LinkedPerson[] => [
  {
    person: charlie,
    accounts: [
      {
        kind: "github",
        handle: "charlietlamb",
        key: "github:user:charlietlamb",
      },
      { kind: "slack", handle: "Charlie", key: "slack:user:T01:U01" },
      { kind: "linear", handle: "charlie", key: "linear:user:charlie" },
    ],
  },
  {
    person: priya,
    accounts: [
      { kind: "github", handle: "priyar", key: "github:user:priyar" },
      { kind: "slack", handle: "Priya", key: "slack:user:T01:U02" },
    ],
  },
  {
    person: maya,
    accounts: [
      { kind: "slack", handle: "Maya", key: "slack:user:T01:U04" },
      { kind: "linear", handle: "maya", key: "linear:user:maya" },
    ],
  },
];

export const seedUnlinked = () => [
  { kind: "github", handle: "jkimura", key: "github:user:jkimura" } as const,
  { kind: "slack", handle: "Jun Kimura", key: "slack:user:T01:U09" } as const,
];

export const seedUsage = (): Usage => ({
  total: 30_670,
  bySource: [
    { kind: "slack", name: "Slack", count: 18_420 },
    { kind: "github", name: "GitHub", count: 5310 },
    { kind: "linear", name: "Linear", count: 3180 },
    { kind: "capy", name: "Capy", count: 2640 },
    { kind: "vercel", name: "Vercel", count: 1120 },
  ],
});
