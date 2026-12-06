import { expect, test } from "bun:test";
import type { Chain } from "@/ledger/api/contract/chain";
import { chainFacts } from "@/ledger/features/chains/chain-facts";

const at = (type: string, occurredAt: string) => ({ type, occurredAt });

test("a shipped chain ends when its ticket moved, not at a later PR close", () => {
  const chain = {
    state: "shipped",
    items: [
      at("slack.message.posted", "2026-12-06T10:41:00Z"),
      at("linear.issue.moved", "2026-12-06T11:24:00Z"),
      at("github.pull_request.closed", "2026-12-06T11:38:00Z"),
    ],
  } as unknown as Chain;
  expect(chainFacts(chain).ended).toEqual({
    label: "Shipped",
    at: "2026-12-06T11:24:00Z",
  });
});
