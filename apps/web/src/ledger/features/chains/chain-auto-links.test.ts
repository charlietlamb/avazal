import { expect, test } from "bun:test";
import type { Chain } from "@/ledger/api/contract/chain";
import { autoJoins } from "@/ledger/features/chains/chain-auto-links";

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
      text: "VAT is a few cents high on discounted orders\nsecond line",
      refs: [],
    },
  ],
} as unknown as Chain;

test("an auto link names the message that joined and what it joined", () => {
  expect(autoJoins(chain)).toMatchObject([
    {
      kind: "slack",
      label: "VAT is a few cents high on discounted orders",
      reason: "discusses #1418, AVA-6",
    },
  ]);
});
