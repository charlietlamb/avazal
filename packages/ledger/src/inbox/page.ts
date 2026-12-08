import { Array as Arr, Order } from "effect";
import type { InboxItem, Stage } from "../schema/inbox";
import { inboxOrder, type Rank, rankOf, rankOrder } from "./priority";

export const groupPage = (
  items: readonly InboxItem[],
  group: Stage,
  limit: number,
  after?: Rank
) => {
  const rest = Arr.sort(
    items.filter(
      (item) =>
        item.stage === group &&
        (after === undefined ||
          Order.greaterThan(rankOrder)(rankOf(item), after))
    ),
    inboxOrder
  );
  const page = rest.slice(0, limit);
  const last = page.at(-1);
  return {
    items: page,
    next: rest.length > limit && last ? rankOf(last) : undefined,
  };
};

export const countsOf = ({
  items,
  hidden,
}: {
  readonly items: readonly InboxItem[];
  readonly hidden: number;
}) => ({
  needsYou: items.filter((item) => item.stage === "needsYou").length,
  waiting: items.filter((item) => item.stage === "waiting").length,
  hidden,
});
