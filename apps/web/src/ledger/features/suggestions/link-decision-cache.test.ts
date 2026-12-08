import { expect, test } from "bun:test";
import { QueryClient } from "@tanstack/react-query";
import type { Chain } from "@/ledger/api/contract/chain";
import { applyLinkDecision } from "@/ledger/features/suggestions/link-decision-cache";
import { chainKeys } from "@/ledger/queries/chain-queries";
import { suggestionKeys } from "@/ledger/queries/suggestion-queries";

const LINK = { from: "linear:AVA-6", to: "github:acme/app/pull/9", rel: "x" };
const MINE = ["ledger", "suggestions", "chain", "wrk_a"];

const chain = (anchor: string) =>
  ({ anchor, confirmedLinks: [], items: [] }) as unknown as Chain;

const seeded = () => {
  const client = new QueryClient();
  client.setQueryData(chainKeys.detail("wrk_a"), chain("linear:AVA-6"));
  client.setQueryData(chainKeys.detail("wrk_b"), chain("linear:AVA-7"));
  client.setQueryData(MINE, [{ id: "wrk_c", decide: LINK }]);
  return client;
};

const linksOf = (client: QueryClient, id: string) =>
  client.getQueryData<Chain>(chainKeys.detail(id))?.confirmedLinks;

test("linking moves a suggestion into its chain's links at once", async () => {
  const client = seeded();
  await applyLinkDecision(client, [LINK], "confirm");
  expect(linksOf(client, "wrk_a")).toEqual([LINK]);
  expect(linksOf(client, "wrk_b")).toEqual([]);
  expect(client.getQueryData(MINE)).toEqual([]);
  expect(client.getQueriesData({ queryKey: suggestionKeys })).toHaveLength(1);
});

test("unlinking drops the link, and a failure puts everything back", async () => {
  const client = seeded();
  await applyLinkDecision(client, [LINK], "confirm");
  const rollback = await applyLinkDecision(client, [LINK], "reject");
  expect(linksOf(client, "wrk_a")).toEqual([]);
  rollback();
  expect(linksOf(client, "wrk_a")).toEqual([LINK]);
});
