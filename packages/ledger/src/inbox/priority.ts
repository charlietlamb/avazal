import { DateTime, Order } from "effect";
import type { InboxItem, ShownAs } from "../schema/inbox";

type Ordered = Pick<InboxItem, "ask" | "shownAs" | "lastAskedAt">;

const PRIORITY: Record<ShownAs, number> = {
  decide: 1,
  tell: 2,
  reply: 3,
};

export const priorityOf = (item: Ordered) =>
  item.shownAs === undefined ? 0 : PRIORITY[item.shownAs];

export const inboxOrder: Order.Order<Ordered> = Order.combineAll([
  Order.mapInput(Order.number, priorityOf),
  Order.mapInput(Order.reverse(DateTime.Order), (item) => item.lastAskedAt),
  Order.mapInput(Order.string, (item) => item.ask),
]);
