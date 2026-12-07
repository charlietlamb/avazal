import { expect, test } from "bun:test";
import type { EventView } from "@/ledger/api/contract/event";
import { describeEvent } from "@/ledger/features/people/describe-event";

const event = (type: string, data: Record<string, unknown>) =>
  ({
    type,
    title: "Fix VAT rounding",
    text: "shipped",
    data,
    refs: [],
  }) as unknown as EventView;

test("a pull request with its number and ticket shows both", () => {
  expect(
    describeEvent(
      event("github.pull_request.opened", { number: 12, key: "ENG-4" })
    )
  ).toEqual({
    verb: "Opened",
    chip: { label: "#12 Fix VAT rounding", pullRequest: true },
    ticket: "ENG-4",
  });
});

test("a pull request without a ticket or number shows neither", () => {
  expect(describeEvent(event("github.pull_request.merged", {}))).toEqual({
    verb: "Merged",
    chip: { label: "Fix VAT rounding", pullRequest: true },
  });
});

test("a Slack message names its channel", () => {
  expect(
    describeEvent(event("slack.message.posted", { channelName: "support" }))
  ).toEqual({
    verb: "Posted in",
    chip: { label: "# support", pullRequest: false },
    text: "shipped",
  });
});

test("a Slack message without a channel name shows no chip, not its raw id", () => {
  for (const data of [{}, { channel: "C0CBNGCUAKY" }, { channelName: "" }]) {
    expect(describeEvent(event("slack.message.posted", data))).toEqual({
      verb: "Posted",
      text: "shipped",
    });
  }
});
