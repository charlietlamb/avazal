import { expect, test } from "bun:test";
import type { Chain } from "@/ledger/api/contract/chain";
import { joinsOf } from "@/ledger/features/chains/chain-auto-links";

const chain = {
  autoLinks: [
    {
      from: "evt_thread",
      to: "github:acme/app/pull/1418",
      rel: "discusses",
      confidence: 0.96,
    },
    { from: "evt_thread", to: "linear:AVA-6", rel: "touches" },
  ],
  items: [
    {
      id: "evt_thread",
      type: "slack.message.posted",
      subject: "slack:C1:1.0",
      title: "Message in #eng",
      text: "<@U07CHARLIE|Charlie> VAT is a few cents high in <#C1|eng>\nsecond line",
      refs: [],
    },
  ],
} as unknown as Chain;

test("an auto link names the message that joined and what it joined", () => {
  expect(joinsOf(chain, chain.autoLinks)).toMatchObject([
    {
      kind: "slack",
      label: "@Charlie VAT is a few cents high in #eng",
      reason: "discusses app#1418, AVA-6",
    },
  ]);
});
