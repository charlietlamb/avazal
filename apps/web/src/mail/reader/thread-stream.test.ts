import { expect, test } from "bun:test";
import type { ThreadMessage } from "@avazal/schema/mail/ai";
import { threadStream } from "@/mail/reader/thread-stream";

const UTC = "UTC";
const OWNER = { email: "charlie@avazal.com" };
const NOW = new Date("2026-10-19T10:15:00Z");

const message = (
  id: string,
  sentAt: string,
  overrides: Partial<ThreadMessage> = {}
): ThreadMessage => ({
  id,
  from: "Maya Chen <maya@northbeam.vc>",
  fromEmail: "maya@northbeam.vc",
  to: "Charlie Lamb <charlie@avazal.com>",
  cc: "",
  sentAt: new Date(sentAt),
  text: "",
  html: null,
  fromOwner: false,
  attachments: [],
  ...overrides,
});

const stream = (messages: readonly ThreadMessage[]) =>
  threadStream({ messages, now: NOW, owner: OWNER, timeZone: UTC });

test("a day label opens each local day", () => {
  const items = stream([
    message("a", "2026-10-17T09:00:00Z"),
    message("b", "2026-10-17T15:00:00Z"),
    message("c", "2026-10-18T08:00:00Z"),
    message("d", "2026-10-19T09:41:00Z"),
  ]);
  expect(
    items.map((item) => (item.kind === "day" ? item.label : item.message.id))
  ).toEqual([
    "Saturday 17th October",
    "a",
    "b",
    "Yesterday",
    "c",
    "Today",
    "d",
  ]);
});

test("the day boundary follows the time zone", () => {
  const messages = [
    message("a", "2026-10-17T23:30:00Z"),
    message("b", "2026-10-18T00:30:00Z"),
  ];
  const kinds = (timeZone: string) =>
    threadStream({ messages, now: NOW, owner: OWNER, timeZone }).map(
      (item) => item.kind
    );
  expect(kinds("UTC")).toEqual(["day", "message", "day", "message"]);
  expect(kinds("Asia/Tokyo")).toEqual(["day", "message", "message"]);
});

test("recipients show only on the message where they change", () => {
  const items = stream([
    message("a", "2026-10-19T09:00:00Z"),
    message("b", "2026-10-19T09:10:00Z", {
      from: "Charlie Lamb <charlie@avazal.com>",
      fromEmail: "charlie@avazal.com",
      fromOwner: true,
      to: "Maya Chen <maya@northbeam.vc>",
    }),
    message("c", "2026-10-19T09:20:00Z", {
      cc: "Sam Patel <sam@avazal.com>",
    }),
  ]);
  expect(
    items.flatMap((item) => (item.kind === "message" ? [item.recipients] : []))
  ).toEqual([null, null, "to you, Sam"]);
});
