import { describe, expect, test } from "bun:test";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type {
  ChatFile,
  ChatMessage,
} from "@avazal/schema/chat/messages/message";
import { laterPreview } from "@/chat/later/later-view";

const file: ChatFile = {
  id: ExternalId.make("F1"),
  name: "Invoice layout v3.pdf",
  title: null,
  mimeType: "application/pdf",
  fileType: "pdf",
  mode: "hosted",
  size: 1_468_006,
  imageSize: null,
  access: "ok",
  deletedAt: null,
};

const message = (
  text: string,
  files: readonly ChatFile[] = []
): ChatMessage => ({
  conversationId: ConversationId.make("chcv_d0maya"),
  id: ExternalId.make("1"),
  sentAt: new Date("2026-10-21T09:00:00Z"),
  author: { _tag: "Member", memberId: ExternalId.make("U0MAYA") },
  kind: "message",
  system: null,
  content:
    text === ""
      ? { blocks: [] }
      : { blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text }] }] },
  attachments: [],
  thread: null,
  editedAt: null,
  restricted: null,
  files,
  reactions: [],
  pinned: false,
  deletedAt: null,
});

describe("laterPreview", () => {
  test("shows the text, or the file as name, type and size", () => {
    expect(laterPreview(message("Can we do 15%?"))).toBe("Can we do 15%?");
    expect(laterPreview(message("", [file]))).toBe(
      "Invoice layout v3.pdf · PDF · 1.4 MB"
    );
  });

  test("says when the message is gone", () => {
    expect(laterPreview(null)).toBe("This message is no longer available.");
  });
});
