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

test("a Slack reply names its thread, never the raw timestamp", () => {
  const reply = (label?: string) =>
    ({
      id: "evt_reply",
      subject: "slack:C1:2.0",
      data: { channelName: "team" },
      refs: [{ rel: "replies_to", to: "slack:C1:1796654964.191789", label }],
    }) as unknown as EventView;
  expect(eventFields(reply("Ayush's thread in #team"))[0]?.values).toEqual([
    "Ayush's thread in #team",
  ]);
  expect(eventFields(reply())[0]?.values).toEqual(["Thread in #team"]);
});

test("an inferred link reads as a suggestion with its confidence", () => {
  expect(
    eventFields({
      refs: [],
      subject: "slack:C1:1.0",
      suggestions: [
        {
          from: "slack:C1:1.0",
          to: "github:useautumn/autumn/pull/6850",
          rel: "discusses",
          confidence: 0.75,
        },
      ],
    } as unknown as EventView)
  ).toEqual([
    { label: "Suggested", style: "suggested", values: ["autumn#6850", "75%"] },
  ]);
});
