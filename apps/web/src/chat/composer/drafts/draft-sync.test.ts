import { describe, expect, test } from "bun:test";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import type { ChatDraft } from "@avazal/schema/chat/messages/saved";
import type { UploadedFile } from "@avazal/schema/chat/messages/uploaded-file";
import {
  decideDraft,
  draftFor,
  reconcileRemote,
  withDraft,
  withoutDraft,
} from "@/chat/composer/drafts/draft-sync";

const text = (value: string): RichText => ({
  blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text: value }] }],
});

const body = (value: string, files: readonly UploadedFile[] = []) => ({
  content: text(value),
  files,
});

const plan: UploadedFile = {
  fileId: ExternalId.make("F1"),
  name: "plan.pdf",
  mimeType: "application/pdf",
  size: 10,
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
  files: [],
  source: "avazal",
  updatedAt: new Date(at),
});

describe("decideDraft", () => {
  test("saves new content when nothing is saved yet", () => {
    expect(decideDraft(null, body("Hello"))).toEqual({
      kind: "save",
      body: body("Hello"),
    });
  });

  test("skips when the content and files match what the server has", () => {
    expect(decideDraft(body("Hello", [plan]), body("Hello", [plan]))).toEqual({
      kind: "skip",
    });
  });

  test("saves when the content changed", () => {
    expect(decideDraft(body("Hello"), body("Hello there"))).toEqual({
      kind: "save",
      body: body("Hello there"),
    });
  });

  test("saves when a file is attached or removed", () => {
    expect(decideDraft(body("Hello"), body("Hello", [plan]))).toEqual({
      kind: "save",
      body: body("Hello", [plan]),
    });
    expect(decideDraft(body("Hello", [plan]), body("Hello"))).toEqual({
      kind: "save",
      body: body("Hello"),
    });
  });

  test("keeps a draft that only has files", () => {
    expect(decideDraft(null, body("   ", [plan]))).toEqual({
      kind: "save",
      body: body("   ", [plan]),
    });
  });

  test("deletes a saved draft once the composer is cleared", () => {
    expect(
      decideDraft(body("Hello", [plan]), { content: { blocks: [] }, files: [] })
    ).toEqual({ kind: "delete" });
  });

  test("skips a blank composer with no saved draft", () => {
    expect(decideDraft(null, body("   "))).toEqual({ kind: "skip" });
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

describe("reconcileRemote", () => {
  test("restores a newer server draft over the device-cached copy", () => {
    expect(
      reconcileRemote(body("cached"), body("cached and more"), true)
    ).toEqual({ kind: "restore", body: body("cached and more") });
  });

  test("keeps a draft that matches the server", () => {
    expect(reconcileRemote(body("same"), body("same"), true)).toEqual({
      kind: "keep",
    });
  });

  test("clears a cached draft the server no longer has once fetched", () => {
    expect(reconcileRemote(body("sent already"), undefined, true)).toEqual({
      kind: "restore",
      body: null,
    });
    expect(reconcileRemote(body("sent already"), undefined, false)).toEqual({
      kind: "keep",
    });
    expect(reconcileRemote(null, undefined, true)).toEqual({ kind: "keep" });
  });
});
