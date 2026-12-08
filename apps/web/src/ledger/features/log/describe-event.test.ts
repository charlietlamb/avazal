import { expect, test } from "bun:test";
import type { EventView } from "@/ledger/api/contract/event";
import { describeEvent } from "@/ledger/features/log/describe-event";

const moved = (state: string, stateType: string) =>
  ({
    type: "linear.issue.moved",
    title: "Invoice VAT",
    data: { state, stateType },
    refs: [],
  }) as unknown as EventView;

test("a ticket moved to Linear's In Progress gets the started state icon", () => {
  expect(
    describeEvent(moved("In Progress", "started")).parts.at(-1)
  ).toMatchObject({ text: "In Progress", state: "doing" });
});

test("a merged pull request's chip carries the merged state", () => {
  const merged = {
    type: "github.pull_request.merged",
    title: "Fix VAT rounding",
    data: {},
    refs: [],
  } as unknown as EventView;
  expect(describeEvent(merged).parts).toEqual([
    { kind: "chip", text: "Fix VAT rounding", state: "pr-merged" },
  ]);
});

test("a Slack production deploy reads as deploying to production with its state", () => {
  const deploy = (type: string) =>
    describeEvent({ type, data: {}, refs: [] } as unknown as EventView);
  expect(
    ["started", "succeeded", "failed"].map((state) =>
      deploy(`slack.deployment.${state}`)
    )
  ).toEqual([
    {
      verb: "started deploying to",
      parts: [{ kind: "chip", text: "production", state: "doing" }],
    },
    {
      verb: "deployed to",
      parts: [{ kind: "chip", text: "production", state: "done" }],
    },
    {
      verb: "failed to deploy to",
      parts: [{ kind: "chip", text: "production", state: "blocked" }],
    },
  ]);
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
      { kind: "chip", text: "Fix VAT rounding", state: undefined },
      { kind: "word", text: "to" },
      { kind: "chip", text: "main", state: undefined },
    ],
  });
});

const slack = (type: string, data: Record<string, unknown>, text?: string) =>
  ({ type, data, text, refs: [] }) as unknown as EventView;

test("a Slack message reads as in its channel with the message, locked when private", () => {
  expect(
    describeEvent(
      slack("slack.message.posted", { channelName: "eng" }, "shipping it")
    )
  ).toEqual({
    verb: "in",
    parts: [
      { kind: "chip", text: "# eng", locked: false },
      { kind: "message", text: "shipping it" },
    ],
  });
  expect(
    describeEvent(
      slack("slack.message.posted", { channelName: "eng", restricted: true })
    ).parts[0]
  ).toEqual({ kind: "chip", text: "# eng", locked: true });
});

test("choosing or stopping a Slack channel names the channel, with a lock when private", () => {
  expect(
    describeEvent(
      slack("avazal.source.target_added", {
        target: "C1",
        name: "secret",
        restricted: true,
      })
    )
  ).toEqual({
    verb: "started recording",
    parts: [{ kind: "chip", text: "# secret", locked: true }],
  });
  expect(
    describeEvent(
      slack("avazal.source.target_removed", { target: "C2", name: "twitter" })
    )
  ).toEqual({
    verb: "stopped recording",
    parts: [{ kind: "chip", text: "# twitter", locked: false }],
  });
});

test("a channel choice recorded without its private name reads as a private channel", () => {
  expect(
    describeEvent(slack("avazal.source.target_added", { target: "C3" })).parts
  ).toEqual([{ kind: "chip", text: "private channel", locked: true }]);
});
