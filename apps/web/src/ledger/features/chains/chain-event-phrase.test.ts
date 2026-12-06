import { expect, test } from "bun:test";
import type { EventView } from "@/ledger/api/contract/event";
import { chainEventPhrase } from "@/ledger/features/chains/chain-event-phrase";

const event = (type: string, data: Record<string, unknown> = {}) =>
  ({ type, title: "Invoice VAT", data, refs: [] }) as unknown as EventView;

test("an assignment names who the ticket went to", () => {
  expect(
    chainEventPhrase(event("linear.issue.assigned", { assignee: "Ada" }))
  ).toEqual([
    { text: "assigned it to", tone: "muted" },
    { text: "Ada", tone: "ink" },
  ]);
});

test("an assignment with no assignee reads as unassigned", () => {
  expect(chainEventPhrase(event("linear.issue.assigned"))).toEqual([
    { text: "unassigned it", tone: "muted" },
  ]);
});
