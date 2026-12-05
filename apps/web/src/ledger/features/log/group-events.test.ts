import { expect, test } from "bun:test";
import type { EventChain, EventView } from "@/ledger/api/contract/event";
import { groupByChain, itemKey } from "@/ledger/features/log/group-events";

const chain = (id: string): EventChain => ({
  id,
  key: id.toUpperCase(),
  title: `Chain ${id}`,
  state: "in_review",
});

const event = (id: string, chainId?: string) =>
  ({
    id,
    ...(chainId === undefined ? {} : { chain: chain(chainId) }),
  }) as unknown as EventView;

test("groups events under their chain by most recent event, unchained last", () => {
  const items = groupByChain([
    event("evt_1"),
    event("evt_2", "wrk_b"),
    event("evt_3", "wrk_a"),
    event("evt_4", "wrk_b"),
  ]);
  expect(items.map(itemKey)).toEqual([
    "chain:wrk_b",
    "evt_2",
    "evt_4",
    "chain:wrk_a",
    "evt_3",
    "chain:",
    "evt_1",
  ]);
  expect(
    items.flatMap((item) => (item.kind === "chain" ? [item.count] : []))
  ).toEqual([2, 1, 1]);
});
