import { expect, test } from "bun:test";
import type { WireEvent } from "@/ledger/api/contract/log";
import { toEventView } from "@/ledger/queries/to-event-view";

const wire = {
  id: "evt_thread",
  seq: 1,
  organizationId: "org_acme",
  sourceId: "src_slack",
  type: "slack.message.posted",
  subject: "slack:C1:1.0",
  title: "Message in #eng",
  occurredAt: "2026-12-06T02:00:00.000Z",
  receivedAt: "2026-12-06T02:00:00.000Z",
  timeSource: "occurred",
  refs: [
    {
      from: "evt_thread",
      to: "slack:C1:0.5",
      rel: "replies_to",
      tier: "verified",
      basis: "thread",
    },
    {
      from: "evt_thread",
      to: "github:acme/app/pull/7",
      rel: "discusses",
      tier: "inferred",
      basis: "judge-discusses",
      confidence: 0.87,
    },
  ],
} as unknown as WireEvent;

test("a shared Slack message keeps its author, text and link", () => {
  const view = toEventView(
    {
      ...wire,
      data: {
        channelName: "team",
        attachments: [
          {
            author: "sarath",
            from: "https://acme.slack.com/archives/C1/p1",
            text: "Medium has run clean",
          },
          { title: "PR 884", service: "GitHub" },
        ],
      },
    } as unknown as WireEvent,
    new Map()
  );
  expect(view.shared).toEqual([
    {
      author: "sarath",
      link: "https://acme.slack.com/archives/C1/p1",
      text: "Medium has run clean",
    },
  ]);
  expect(view.data).toEqual({ channelName: "team" });
});

test("a suggested link is kept apart from the event's settled links", () => {
  const view = toEventView(wire, new Map());
  expect(view.refs).toEqual([{ rel: "replies_to", to: "slack:C1:0.5" }]);
  expect(view.suggestions).toEqual([
    {
      from: "evt_thread",
      to: "github:acme/app/pull/7",
      rel: "discusses",
      confidence: 0.87,
    },
  ]);
});
