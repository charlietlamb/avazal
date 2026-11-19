import { expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import {
  sharedFileIds,
  sharedMessageContent,
  sharedMessagePlace,
  sharedMessageTime,
} from "./shared-message-content";

const share: ChatMessage["attachments"][number] = {
  _tag: "MessageShare",
  conversationExternalId: ExternalId.make("C123"),
  messageId: ExternalId.make("1720000000.123456"),
  preview: { authorName: "Charlie", text: "Hello" },
};
const url = "https://avazal.slack.com/archives/C123/p1720000000123456";
test("a permalink with an available matching preview is suppressed", () => {
  const content = {
    blocks: [
      { _tag: "Section" as const, inlines: [{ _tag: "Link" as const, url }] },
    ],
  };
  expect(
    sharedMessageContent({ content, attachments: [share] }).blocks
  ).toEqual([]);
  expect(sharedMessageContent({ content, attachments: [] })).toEqual(content);
  for (const other of [
    url.replace("C123", "C456"),
    url.replace("slack.com", "slack.com.evil.test"),
    url.replace("123456", "654321"),
  ]) {
    const different = {
      blocks: [
        {
          _tag: "Section" as const,
          inlines: [{ _tag: "Link" as const, url: other }],
        },
      ],
    };
    expect(
      sharedMessageContent({ content: different, attachments: [share] })
    ).toEqual(different);
  }
  const sentence = {
    blocks: [
      {
        _tag: "Section" as const,
        inlines: [
          { _tag: "Link" as const, url },
          { _tag: "Text" as const, text: " this too 🙃" },
        ],
      },
    ],
  };
  expect(
    sharedMessageContent({ content: sentence, attachments: [share] })
  ).toEqual({
    blocks: [
      {
        _tag: "Section",
        inlines: [{ _tag: "Text", text: "this too 🙃" }],
      },
    ],
  });
});

test("a permalink inside plain text is removed from the sentence", () => {
  const content = {
    blocks: [
      {
        _tag: "Section" as const,
        inlines: [{ _tag: "Text" as const, text: `${url} this too` }],
      },
    ],
  };
  expect(sharedMessageContent({ content, attachments: [share] })).toEqual({
    blocks: [
      { _tag: "Section", inlines: [{ _tag: "Text", text: "this too" }] },
    ],
  });
});

test("a permalink stored as plain text is suppressed like a link", () => {
  const content = {
    blocks: [
      {
        _tag: "Section" as const,
        inlines: [{ _tag: "Text" as const, text: ` ${url}\n` }],
      },
    ],
  };
  expect(
    sharedMessageContent({ content, attachments: [share] }).blocks
  ).toEqual([]);
  expect(sharedMessageContent({ content, attachments: [] })).toEqual(content);
});

test("a descriptive link label remains part of the message", () => {
  const content = {
    blocks: [
      {
        _tag: "Section" as const,
        inlines: [
          { _tag: "Link" as const, url, text: "Read this before deploying" },
        ],
      },
    ],
  };
  expect(sharedMessageContent({ content, attachments: [share] })).toEqual(
    content
  );
});

test("a share says where it came from the way Slack does", () => {
  expect(sharedMessagePlace(undefined)).toBe("From a private conversation");
  expect(sharedMessagePlace({ kind: "dm", name: null })).toBe("Direct message");
  expect(sharedMessagePlace({ kind: "group", name: "mpdm" })).toBe(
    "Direct message"
  );
  expect(sharedMessagePlace({ kind: "private", name: "launch" })).toBe(
    "Posted in #launch"
  );
  expect(sharedMessagePlace({ kind: "channel", name: "social" })).toBe(
    "Posted in #social"
  );
  expect(sharedMessagePlace({ kind: "channel", name: "incidents" }, true)).toBe(
    "From a thread in #incidents"
  );
});

test("a share is stamped with its time the way Slack does", () => {
  const now = new Date(2026, 10, 18, 23, 57);
  expect(sharedMessageTime(new Date(2026, 10, 18, 23, 28), now)).toBe(
    "11:28 PM"
  );
  expect(sharedMessageTime(new Date(2026, 10, 17, 9, 5), now)).toBe(
    "Yesterday at 9:05 AM"
  );
});

test("files carried by a share are collected so they render inside it", () => {
  expect([
    ...sharedFileIds([{ ...share, fileIds: [ExternalId.make("F1")] }]),
  ]).toEqual(["F1"]);
  expect(sharedFileIds([share]).size).toBe(0);
});
