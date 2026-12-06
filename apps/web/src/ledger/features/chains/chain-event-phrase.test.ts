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

test("assigning the ticket to yourself reads as taking it", () => {
  const own = {
    ...event("linear.issue.assigned", {
      assignee: "Ada Lovelace",
      actorName: "Ada Lovelace",
    }),
    actor: "linear:user:ada",
  } as EventView;
  expect(chainEventPhrase(own)).toEqual([{ text: "took it", tone: "muted" }]);
});

test("a thread reply reads as a reply", () => {
  expect(
    chainEventPhrase(
      event("slack.message.posted", { parent: "1.0", channelName: "eng" })
    )
  ).toEqual([
    { text: "replied in", tone: "muted" },
    { text: "# eng", tone: "ink" },
  ]);
});
