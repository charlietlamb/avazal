import { describe, expect, test } from "bun:test";
import { ConversationId, ExternalId } from "@avazal/schema/chat-ids";
import type { RichText } from "@avazal/schema/chat-rich-text";
import type { ChatDraft } from "@avazal/schema/chat-saved";
import {
  decideDraft,
  draftFor,
  isBlankContent,
  withDraft,
  withoutDraft,
} from "@/chat/composer/draft-sync";

const text = (value: string): RichText => ({
  blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text: value }] }],
});

const mention: RichText = {
  blocks: [
    {
      _tag: "Section",
      inlines: [{ _tag: "MemberMention", memberId: ExternalId.make("U0MAYA") }],
    },
  ],
};

const general = ConversationId.make("chcv_general");
const root = ExternalId.make("1700000000.000100");

const draft = (
  threadRootId: ExternalId | null,
  value: string,
  at = "2026-10-21T10:00:00Z"
): ChatDraft => ({
  conversationId: general,
  threadRootId,
  content: text(value),
  updatedAt: new Date(at),
});

describe("isBlankContent", () => {
  test("whitespace-only text is blank, a mention is not", () => {
    expect(isBlankContent({ blocks: [] })).toBe(true);
    expect(isBlankContent(text("  \n "))).toBe(true);
    expect(isBlankContent(mention)).toBe(false);
    expect(isBlankContent(text("hi"))).toBe(false);
  });
});

describe("decideDraft", () => {
  test("saves new content when nothing is saved yet", () => {
    expect(decideDraft(null, text("Hello"))).toEqual({
      kind: "save",
      content: text("Hello"),
    });
  });

  test("skips when the content matches what the server has", () => {
    expect(decideDraft(text("Hello"), text("Hello"))).toEqual({
      kind: "skip",
    });
  });

  test("saves when the content changed", () => {
    expect(decideDraft(text("Hello"), text("Hello there"))).toEqual({
      kind: "save",
      content: text("Hello there"),
    });
  });

  test("deletes a saved draft once the composer is cleared", () => {
    expect(decideDraft(text("Hello"), { blocks: [] })).toEqual({
      kind: "delete",
    });
  });

  test("skips a blank composer with no saved draft", () => {
    expect(decideDraft(null, text("   "))).toEqual({ kind: "skip" });
  });
});

describe("draft cache", () => {
  test("finds a draft by conversation and thread root", () => {
    const page = { drafts: [draft(null, "stream"), draft(root, "reply")] };
    expect(
      draftFor(page, { conversationId: general, threadRootId: root })?.content
    ).toEqual(text("reply"));
    expect(
      draftFor(page, { conversationId: general, threadRootId: null })?.content
    ).toEqual(text("stream"));
    expect(
      draftFor(undefined, { conversationId: general, threadRootId: null })
    ).toBeUndefined();
  });

  test("upserts a draft to the top and removes by key", () => {
    const page = { drafts: [draft(root, "reply"), draft(null, "old")] };
    const saved = withDraft(page, draft(null, "new", "2026-10-21T11:00:00Z"));
    expect(saved.drafts.map((entry) => entry.content)).toEqual([
      text("new"),
      text("reply"),
    ]);
    expect(
      withoutDraft(saved, {
        conversationId: general,
        threadRootId: root,
      }).drafts.map((entry) => entry.content)
    ).toEqual([text("new")]);
  });
});
