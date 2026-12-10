import type { InboxItem } from "../schema/inbox";
import { NOW_BAR } from "./sensitivity";

export const INBOX_TIERS = ["now", "next", "later", "cleared"] as const;
export type InboxTier = (typeof INBOX_TIERS)[number];

const STALE = 7 * 86_400_000;
const NOW_ACTIONS: ReadonlySet<InboxItem["action"]> = new Set([
  "blocking",
  "changesRequested",
  "urgentIssue",
]);

export const inboxTierOf = (
  item: Pick<InboxItem, "stage" | "action" | "important">,
  age: number
): InboxTier => {
  if (item.stage === "done") {
    return "cleared";
  }
  if (item.stage !== "needsYou" || age >= STALE || item.action === "openPr") {
    return "later";
  }
  return NOW_ACTIONS.has(item.action) || (item.important ?? 0) >= NOW_BAR
    ? "now"
    : "next";
};
