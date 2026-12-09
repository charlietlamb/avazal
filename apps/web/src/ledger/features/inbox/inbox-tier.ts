import type { InboxView } from "@/ledger/queries/compose-inbox";

const INBOX_TIERS = ["now", "next", "later", "cleared"] as const;

export type InboxTier = (typeof INBOX_TIERS)[number];

export interface InboxTierGroup {
  readonly tier: InboxTier;
  readonly views: readonly InboxView[];
}

const DAY = 86_400_000;
const FRESH_REVIEW = 2 * DAY;
const STALE = 7 * DAY;

export const tierOf = ({ item }: InboxView, now: number): InboxTier => {
  const age = now - new Date(item.lastAskedAt).getTime();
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

export const groupByTier = (
  views: readonly InboxView[],
  now: number
): InboxTierGroup[] =>
  INBOX_TIERS.map((tier) => ({
    tier,
    views: views.filter(({ item, ...view }) => {
      if (item.stage === "done") {
        const cause = item.cause;
        return (
          tier === "cleared" &&
          (cause?._tag === "resolved" || cause?._tag === "finished") &&
          new Date(cause.event.occurredAt).toDateString() ===
            new Date(now).toDateString()
        );
      }
      return tierOf({ item, ...view }, now) === tier;
    }),
  })).filter((group) => group.views.length > 0);
