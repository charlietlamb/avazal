import type { EventData, EventView } from "@/ledger/api/contract/event";

const AT = "2026-01-01T12:00:00.000Z";

const placeholder = (
  seq: number,
  type: string,
  title: string,
  text: string,
  data?: EventData
): EventView => ({
  id: `evt_placeholder_${seq}`,
  seq,
  organizationId: "",
  sourceId: "",
  subject: "",
  type,
  title,
  text,
  data,
  refs: [],
  timeSource: "received",
  occurredAt: AT,
  receivedAt: AT,
});

export const LOADING_MORE_ROWS = 3;

export const PLACEHOLDER_EVENTS: readonly EventView[] = [
  placeholder(1, "slack.message.posted", "Message", "shipping the retry fix", {
    channel: "eng",
  }),
  placeholder(2, "github.pull_request.opened", "Retry webhook deliveries", ""),
  placeholder(
    3,
    "slack.message.posted",
    "Message",
    "moved standup to 10:30 so we can review the export plan first",
    { channel: "deploys" }
  ),
  placeholder(4, "linear.issue.created", "Rate-limit backfill", ""),
  placeholder(5, "github.pull_request.merged", "Fix flaky export test", ""),
  placeholder(6, "slack.message.posted", "Message", "on it", {
    channel: "support",
  }),
  placeholder(
    7,
    "github.pull_request.opened",
    "Show the chain key next to every linked event in the log",
    ""
  ),
  placeholder(8, "slack.message.posted", "Message", "can someone check acme?", {
    channel: "customers",
  }),
  placeholder(9, "linear.issue.created", "Inbox counts drift after merge", ""),
];
