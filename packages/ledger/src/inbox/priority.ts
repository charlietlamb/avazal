import { DateTime, Order } from "effect";
import type { InboxItem } from "../schema/inbox";

type Ordered = Pick<InboxItem, "ask" | "shownAs" | "lastAskedAt">;

export interface Rank {
  readonly id: string;
  readonly micros: number;
  readonly rank?: number;
}

export const rankOf = (item: Ordered, customerFollowUp = false): Rank => ({
  rank: customerFollowUp && item.shownAs === "tell" ? 0 : 1,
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
