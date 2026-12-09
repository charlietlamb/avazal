import {
  INBOX_TIERS,
  type InboxTier,
  inboxTierOf,
} from "@avazal/ledger/inbox/inbox-tier";
import type { InboxView } from "@/ledger/queries/compose-inbox";

export interface InboxTierGroup {
  readonly tier: InboxTier;
  readonly views: readonly InboxView[];
}

export const tierOf = ({ item }: InboxView, now: number): InboxTier =>
  inboxTierOf(item, now - new Date(item.lastAskedAt).getTime());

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
