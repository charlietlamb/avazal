import type { ChainSummary } from "@/ledger/api/contract/chain";

const PLACEHOLDER_TITLES = [
  "Retry failed webhook deliveries once",
  "Backfill Slack history for every channel",
  "Ledger test: webhook check",
  "Name the Slack channel in an event",
  "Person merge rules",
  "Rework chain heads around tickets",
] as const;

export const CHAIN_PLACEHOLDERS: readonly ChainSummary[] =
  PLACEHOLDER_TITLES.map((title, index) => ({
    id: `placeholder-${index}`,
    key: `ENG-${400 + index}`,
    title,
    state: "todo",
    sources: [],
    people: [],
    lastEventAt: new Date(0).toISOString(),
  }));
