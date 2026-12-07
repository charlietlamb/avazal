import type { Target } from "@/ledger/api/contract/source";

const channel = (name: string, members: number, recorded: boolean): Target => ({
  id: `C_${name.toUpperCase()}`,
  name,
  members,
  recorded,
});

const repo = (name: string, recorded: boolean, pushedAt?: string): Target => ({
  id: `r_${name}`,
  name,
  recorded,
  ...(pushedAt === undefined ? {} : { pushedAt }),
});

const team = (key: string, name: string, issues: number): Target => ({
  id: `t_${key.toLowerCase()}`,
  key,
  name,
  issues,
  recorded: true,
});

export const seedTargets = (): Record<string, Target[]> => ({
  src_slack: [
    channel("eng", 14, true),
    channel("releases", 9, true),
    channel("deploys", 6, false),
    channel("incidents", 11, true),
    channel("general", 31, false),
    channel("design", 3, false),
  ],
  src_github: [
    repo("avazal", true, "2026-12-05T10:00:00Z"),
    repo("infra", true, "2026-12-04T10:00:00Z"),
    repo("docs", true),
    repo("design-tokens", false),
    repo("marketing-site", false),
  ],
  src_linear: [
    team("AVA", "Avazal", 12),
    team("DES", "Design", 4),
    team("LED", "Ledger", 9),
  ],
  src_gmail: [
    { id: "INBOX", name: "Inbox", recorded: true },
    { id: "IMPORTANT", name: "Important", recorded: false },
    { id: "STARRED", name: "Starred", recorded: false },
  ],
});
