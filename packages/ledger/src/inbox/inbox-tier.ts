import type { InboxItem } from "../schema/inbox";

export const INBOX_TIERS = ["now", "next", "later", "cleared"] as const;
export type InboxTier = (typeof INBOX_TIERS)[number];

const DAY = 86_400_000;
const FRESH_REVIEW = 2 * DAY;
const STALE = 7 * DAY;

export const inboxTierOf = (
  item: Pick<InboxItem, "stage" | "action" | "shownAs">,
  age: number
): InboxTier => {
  if (item.stage === "done") {
    return "cleared";
  }
  if (item.stage !== "needsYou" || age >= STALE) {
    return "later";
  }
  switch (item.action) {
    case "blocking":
    case "changesRequested":
    case "urgentIssue":
      return "now";
    case "inProgressIssue":
      return "next";
    case "openPr":
      return "later";
    default:
      break;
  }
  if (
    item.shownAs === "tell" ||
    (item.shownAs === "decide" && age < FRESH_REVIEW)
  ) {
    return "now";
  }
  return "next";
};
