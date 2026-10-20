import { describe, expect, test } from "bun:test";
import type { ThreadMessage } from "@avazal/schema/mail-ai";
import { messageLayout } from "./message-layout";

const message = (id: string, failed = false): ThreadMessage => ({
  id,
  from: id,
  fromEmail: `${id}@x.example`,
  to: "",
  cc: "",
  sentAt: new Date(0),
  text: "",
  html: null,
  fromOwner: failed,
  attachments: [],
  deliveryFailures: failed
    ? [
        {
          recipient: "gone@x.example",
          statusCode: "5.1.1",
          class: "hard",
          receiver: "x.example",
          summary: "The address doesn't exist",
          reportedAt: new Date(0),
        },
      ]
    : [],
});

const kinds = (open: ReadonlySet<string>) => {
  const layout = messageLayout({
    messages: [message("a"), message("sent", true), message("bounce")],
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
  test("a sent message with delivery failures opens by default and still toggles", () => {
    expect(kinds(new Set())).toEqual([
      "a:collapsed",
      "sent:expanded",
      "bounce:expanded",
    ]);
    expect(kinds(new Set(["sent", "a"]))).toEqual([
      "a:expanded",
      "sent:collapsed",
      "bounce:expanded",
    ]);
  });
});
