import { expect, test } from "bun:test";
import type { ThreadMessage } from "@avazal/schema/mail/ai";
import { threadStream } from "@/mail/reader/thread-stream";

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
  threadStream({ messages, now: NOW, owner: OWNER, timeZone: "UTC" });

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

const longThread = (count: number) =>
  Array.from({ length: count }, (_, index) =>
    message(`m${index}`, `2026-10-${10 + index}T09:00:00Z`)
  );

const shape = (items: ReturnType<typeof stream>) =>
  items.map((item) => {
    if (item.kind === "message") {
      return item.message.id;
    }
    return item.kind === "fold" ? `fold:${item.messages.length}` : "day";
  });

test("the middle folds between the first message and the last two", () => {
  expect(shape(stream(longThread(8)))).toEqual([
    "day",
    "m0",
    "fold:5",
    "day",
    "m6",
    "day",
    "m7",
  ]);
});

test("a short middle stays open", () => {
  expect(stream(longThread(6)).some((item) => item.kind === "fold")).toBe(
    false
  );
});

test("an expanded thread shows every message", () => {
  const items = threadStream({
    expanded: true,
    messages: longThread(8),
    now: NOW,
    owner: OWNER,
    timeZone: "UTC",
  });
  expect(items.filter((item) => item.kind === "message")).toHaveLength(8);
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
