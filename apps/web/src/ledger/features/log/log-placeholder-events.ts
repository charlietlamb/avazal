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

export const PLACEHOLDER_EVENTS: readonly EventView[] = [
  placeholder(1, "slack.message.posted", "Message", "shipping the retry fix", {
    channel: "eng",
  }),
  placeholder(2, "github.pull_request.opened", "Retry webhook deliveries", ""),
  placeholder(3, "slack.message.posted", "Message", "moved standup to 10:30", {
    channel: "deploys",
  }),
];
