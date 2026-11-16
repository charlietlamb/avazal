import { describe, expect, test } from "bun:test";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { messageQuote, threadQuote } from "@/agents/message-quote";

const message = (fields: Partial<ChatMessage>): ChatMessage => ({
  conversationId: ConversationId.make("chcv_team"),
  id: ExternalId.make("m1"),
  sentAt: new Date(0),
  author: { _tag: "Unknown" },
  kind: "message",
  system: null,
  content: { blocks: [] },
  attachments: [],
  thread: null,
  editedAt: null,
  restricted: null,
  files: [],
  reactions: [],
  pinned: false,
  deletedAt: null,
  ...fields,
});

const file = (name: string, mimeType: string, deleted = false) => ({
  id: ExternalId.make(name),
  name,
  title: null,
  mimeType,
  fileType: null,
  mode: "hosted" as const,
  size: null,
  imageSize: null,
  access: "ok" as const,
  deletedAt: deleted ? new Date(0) : null,
});

describe("messageQuote", () => {
  test("keeps link URLs behind display text", () => {
    expect(
      messageQuote(
        message({
          content: {
            blocks: [
              {
                _tag: "Section",
                inlines: [
                  { _tag: "Text", text: "see " },
                  { _tag: "Link", url: "https://x.com/polar", text: "Polar" },
                  { _tag: "Text", text: " and " },
                  { _tag: "Link", url: "https://a.dev" },
                ],
              },
            ],
          },
        })
      )
    ).toBe("see [Polar](https://x.com/polar) and https://a.dev");
  });

  test("adds link previews, images and files", () => {
    expect(
      messageQuote(
        message({
          attachments: [
            {
              _tag: "Unfurl",
              url: "https://x.com/polar",
              title: "Polar on X",
              text: "billing = fn(events)",
              imageUrl: "https://pbs.twimg.com/a.jpg",
              imageSize: null,
              service: "X",
              serviceIconUrl: null,
            },
          ],
          files: [
            file("chart.png", "image/png"),
            file("spec.pdf", "application/pdf"),
            file("gone.png", "image/png", true),
          ],
        })
      )
    ).toBe(
      [
        "[Polar on X](https://x.com/polar)\nbilling = fn(events)\nImage: https://pbs.twimg.com/a.jpg",
        "Image: chart.png",
        "File: spec.pdf",
      ].join("\n\n")
    );
  });
});

describe("threadQuote", () => {
  const said = (id: string, text: string, deleted = false) =>
    message({
      id: ExternalId.make(id),
      author: { _tag: "Member", memberId: ExternalId.make(id) },
      content: {
        blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text }] }],
      },
      deletedAt: deleted ? new Date(0) : null,
    });
  const nameOf = (entry: ChatMessage) => `Person ${entry.id}`;

  test("quotes a lone message without a speaker", () => {
    expect(threadQuote([said("a", "swap the plans")], nameOf)).toBe(
      "swap the plans"
    );
  });

  test("quotes every live message in a thread with its speaker", () => {
    expect(
      threadQuote(
        [
          said("a", "swap the plans"),
          said("b", "both at once?"),
          said("c", "never mind", true),
          said("a", "paid one on claude-code"),
        ],
        nameOf
      )
    ).toBe(
      "Person a:\nswap the plans\n\nPerson b:\nboth at once?\n\nPerson a:\npaid one on claude-code"
    );
  });
});
