import { expect, test } from "bun:test";
import type { EventView } from "@/ledger/api/contract/event";
import { eventFields } from "@/ledger/features/log/event-fields";

const message = (data: Record<string, unknown>) =>
  ({ refs: [], data }) as unknown as EventView;

test("a Slack event names its channel instead of showing the channel ID", () => {
  expect(
    eventFields(message({ channel: "C0CBU6N0XKK", channelName: "parity" }))
  ).toEqual([{ label: "Channel", style: "text", values: ["parity"] }]);
});

test("an event without a channel name falls back to the channel ID", () => {
  expect(eventFields(message({ channel: "C0CBU6N0XKK" }))).toEqual([
    { label: "Channel", style: "text", values: ["C0CBU6N0XKK"] },
  ]);
});
