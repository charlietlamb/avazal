import { Array as Arr, Order } from "effect";
import type { InboxItem, Stage } from "../schema/inbox";
import { type Rank, rankOf, rankOrder } from "./priority";

export const groupPage = (
  {
    items,
    followUps,
    blockers,
  }: {
    readonly items: readonly InboxItem[];
    readonly blockers?: ReadonlySet<InboxItem["ask"]>;
    readonly followUps: ReadonlySet<InboxItem["ask"]>;
  },
  group: Stage,
  limit: number,
  after?: Rank
) => {
  const key = (item: InboxItem) =>
    rankOf(item, followUps.has(item.ask), blockers?.has(item.ask));
  const rest = Arr.sort(
    items.filter(
      (item) =>
        item.stage === group &&
        (after === undefined || Order.greaterThan(rankOrder)(key(item), after))
    ),
    Order.mapInput(rankOrder, key)
  );
  const page = rest.slice(0, limit);
  const last = page.at(-1);
  return {
    items: page,
    next: rest.length > limit && last ? key(last) : undefined,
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
