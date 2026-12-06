import { expect, test } from "bun:test";
import type { EventView } from "@/ledger/api/contract/event";
import { describeEvent } from "@/ledger/features/log/describe-event";

const moved = (state: string) =>
  ({
    type: "linear.issue.moved",
    title: "Invoice VAT",
    data: { state },
    refs: [],
  }) as unknown as EventView;

test("a ticket moved to Linear's In Progress gets the in-progress lead", () => {
  expect(describeEvent(moved("In Progress")).parts.at(-1)).toMatchObject({
    text: "In Progress",
    lead: "warning",
  });
});

test("a pushed commit reads as pushed to its branch", () => {
  const pushed = {
    type: "github.commit.pushed",
    title: "Fix VAT rounding",
    data: { branch: "main" },
    refs: [],
  } as unknown as EventView;
  expect(describeEvent(pushed)).toEqual({
    verb: "pushed",
    parts: [
      { kind: "chip", text: "Fix VAT rounding", lead: undefined },
      { kind: "word", text: "to" },
      { kind: "chip", text: "main", lead: undefined },
    ],
  });
});
