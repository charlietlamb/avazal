import { DateTime, Order } from "effect";
import type { InboxItem, ShownAs } from "../schema/inbox";

type Ordered = Pick<InboxItem, "ask" | "shownAs" | "lastAskedAt" | "action">;

export interface Rank {
  readonly id: string;
  readonly micros: number;
  readonly rank?: number;
}

const PRIORITY: Record<ShownAs, number> = {
  decide: 1,
  tell: 2,
  reply: 3,
};

const ACTION_PRIORITY = {
  blocking: 0,
  changesRequested: 0,
  urgentIssue: 0,
  inProgressIssue: PRIORITY.decide,
  openPr: 4,
} satisfies Record<NonNullable<InboxItem["action"]>, number>;

export const priorityOf = (item: Ordered) => {
  if (item.action !== undefined) {
    return ACTION_PRIORITY[item.action];
  }
  return item.shownAs === undefined ? 0 : PRIORITY[item.shownAs];
};

export const rankOf = (item: Ordered, customerFollowUp = false): Rank => ({
  rank: customerFollowUp && item.shownAs === "tell" ? 0 : priorityOf(item),
  micros: DateTime.toEpochMillis(item.lastAskedAt) * 1000,
  id: item.ask,
});

export const rankOrder: Order.Order<Rank> = Order.combineAll([
  Order.mapInput(Order.number, (key: Rank) => key.rank ?? 0),
  Order.mapInput(Order.reverse(Order.number), (key: Rank) => key.micros),
  Order.mapInput(Order.string, (key: Rank) => key.id),
]);

export const inboxOrder: Order.Order<Ordered> = Order.mapInput(
  rankOrder,
  (item) => rankOf(item)
);
