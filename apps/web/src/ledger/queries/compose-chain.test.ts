import { expect, test } from "bun:test";
import type { ServerOutput } from "@/ledger/api/contract/server-operations";
import {
  composeChain,
  composeChainSummary,
} from "@/ledger/queries/compose-chain";

const link = (from: string, tier: string) => ({
  from,
  to: "linear:ENG-1",
  rel: "discusses",
  tier,
});

const work = {
  item: { id: "w1", lastAt: "2026-12-01T00:00:00Z" },
  key: "ENG-1",
  title: "Export drops rows",
  board: "todo",
  events: [],
  eventCount: 0,
  waiting: [],
  links: [
    link("evt_auto", "auto"),
    link("evt_mine", "confirmed"),
    link("evt_key", "extracted"),
  ],
} as unknown as ServerOutput<"work.get">;

test("a link a person confirmed is listed apart from automatic ones so it can be unlinked", () => {
  const chain = composeChain(work, { items: [] });
  expect(chain.autoLinks.map((row) => row.from)).toEqual(["evt_auto"]);
  expect(chain.confirmedLinks.map((row) => row.from)).toEqual(["evt_mine"]);
});

test("an unlinked author shows as their account, and as their person once linked", () => {
  const actor = "github:user:og2701";
  const summary = (person?: string) =>
    composeChainSummary(
      {
        ...work,
        kinds: ["github"],
        people: [person ? { actor, person } : { actor }],
      } as unknown as ServerOutput<"work.list">["items"][number],
      {
        items: [{ personId: "per_og", name: "Oscar Green" }],
      } as unknown as ServerOutput<"members.list">
    ).people;
  const image = "https://github.com/og2701.png?size=64";
  expect(summary()).toEqual([{ id: actor, name: "og2701", image }]);
  expect(summary("per_og")).toEqual([
    { id: "per_og", name: "Oscar Green", image },
  ]);
});
