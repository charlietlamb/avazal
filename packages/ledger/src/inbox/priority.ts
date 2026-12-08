import { DateTime, Order } from "effect";
import type { InboxItem, ShownAs } from "../schema/inbox";

type Ordered = Pick<InboxItem, "ask" | "shownAs" | "lastAskedAt">;

export interface Rank {
  readonly blocker?: boolean;
  readonly id: string;
  readonly micros: number;
  readonly rank?: number;
}

const PRIORITY: Record<ShownAs, number> = {
  decide: 1,
  tell: 2,
  reply: 3,
};

export const priorityOf = (item: Ordered) =>
  item.shownAs === undefined ? 0 : PRIORITY[item.shownAs];

export const rankOf = (
  item: Ordered,
  customerFollowUp = false,
  blocker = false
): Rank => ({
  rank:
    blocker || (customerFollowUp && item.shownAs === "tell")
      ? 0
      : priorityOf(item),
  ...(blocker ? { blocker } : {}),
  micros: DateTime.toEpochMillis(item.lastAskedAt) * 1000,
  id: item.ask,
});

export const rankOrder: Order.Order<Rank> = Order.combineAll([
  Order.mapInput(Order.number, (key: Rank) => key.rank ?? 0),
  Order.mapInput(Order.boolean, (key: Rank) => key.blocker ?? false),
  Order.mapInput(Order.reverse(Order.number), (key: Rank) => key.micros),
  Order.mapInput(Order.string, (key: Rank) => key.id),
]);

export const inboxOrder: Order.Order<Ordered> = Order.mapInput(
  rankOrder,
  (item) => rankOf(item)
);
