import { expect, setSystemTime, test } from "bun:test";
import type { EventView } from "@/ledger/api/contract/event";
import { stageLine } from "@/ledger/features/inbox/inbox-stage-line";
import type { InboxDetailView } from "@/ledger/queries/compose-inbox-detail";

setSystemTime(new Date("2026-12-03T12:00:00Z"));

const pullRequest = {
  id: "evt_pr",
  type: "github.pull_request.opened",
  sourceId: "src_github",
  subject: "github:pr/avazal/avazal/1191",
  occurredAt: "2026-11-24T09:00:00Z",
  data: {},
  refs: [],
} as unknown as EventView;

const message = {
  id: "evt_msg",
  type: "slack.message.posted",
  sourceId: "src_slack",
  subject: "slack:T01/C02ENG/1733158680",
  occurredAt: "2026-11-30T16:58:00Z",
  data: { channel: "eng" },
  refs: [],
} as unknown as EventView;

const view = (thread: readonly EventView[]) =>
  ({
    item: { stage: "needsYou", cause: { _tag: "asked" } },
    events: [pullRequest, message],
    eventCount: 3,
    thread,
  }) as unknown as InboxDetailView;

test("a linked event older than the thread does not move its start", () => {
  expect(stageLine(view([message]))).toBe(
    "Started Monday in # eng · 3 events across Slack and GitHub"
  );
});

test("with no thread the first event starts it", () => {
  expect(stageLine(view([]))).toBe(
    "Started Tue, 24 Nov · 3 events across GitHub and Slack"
  );
});
