import { describe, expect, test } from "bun:test";
import type { ThreadMessage } from "@avazal/schema/mail/ai";
import { messageLayout } from "./message-layout";

const message = (id: string): ThreadMessage => ({
  id,
  from: id,
  fromEmail: `${id}@x.example`,
  to: "",
  cc: "",
  sentAt: new Date(0),
  text: "",
  html: null,
  fromOwner: false,
  attachments: [],
});

const kinds = (open: ReadonlySet<string>) => {
  const layout = messageLayout({
    messages: [message("a"), message("b"), message("newest")],
    open,
    unfolded: false,
  });
  return layout.kind === "list"
    ? layout.entries.map((entry) =>
        entry.kind === "fold" ? "fold" : `${entry.message.id}:${entry.kind}`
      )
    : [];
};

describe("messageLayout", () => {
  test("earlier messages start collapsed, toggle open, and the newest stays expanded", () => {
    expect(kinds(new Set())).toEqual([
      "a:collapsed",
      "b:collapsed",
      "newest:expanded",
    ]);
    expect(kinds(new Set(["b"]))).toEqual([
      "a:collapsed",
      "b:expanded",
      "newest:expanded",
    ]);
  });
});

const ids = (count: number, unfolded = false) => {
  const layout = messageLayout({
    messages: Array.from({ length: count }, (_, index) =>
      message(`m${index + 1}`)
    ),
    open: new Set(),
    unfolded,
  });
  return layout.kind === "list"
    ? layout.entries.map((entry) =>
        entry.kind === "fold"
          ? `fold:${entry.messages.length}`
          : entry.message.id
      )
    : [];
};

describe("folding long threads", () => {
  test("five messages stay unfolded", () => {
    expect(ids(5)).toEqual(["m1", "m2", "m3", "m4", "m5"]);
  });

  test("more than five keeps the first and the last three around the fold", () => {
    expect(ids(12)).toEqual(["m1", "fold:8", "m10", "m11", "m12"]);
    expect(ids(6)).toEqual(["m1", "fold:2", "m4", "m5", "m6"]);
  });

  test("unfolding shows every message", () => {
    expect(ids(7, true)).toHaveLength(7);
  });
});
