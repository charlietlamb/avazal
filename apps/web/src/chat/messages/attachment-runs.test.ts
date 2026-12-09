import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { Attachment } from "@avazal/schema/chat/messages/message";
import { attachmentRuns } from "@/chat/messages/attachment-runs";

const unfurl = (url: string): Attachment => ({
  _tag: "Unfurl",
  url,
  title: null,
  text: null,
  imageUrl: null,
  imageSize: null,
  service: null,
  serviceIconUrl: null,
});

const share: Attachment = {
  _tag: "MessageShare",
  conversationExternalId: ExternalId.make("C1"),
  messageId: ExternalId.make("1.1"),
  preview: { authorName: "Maya", authorIconUrl: null, text: "hi" },
};

describe("attachmentRuns", () => {
  test("groups neighbouring link previews and keeps other cards in place", () => {
    const runs = attachmentRuns([
      unfurl("https://a.com"),
      unfurl("https://b.com"),
      share,
      unfurl("https://c.com"),
      unfurl("https://a.com"),
    ]);
    expect(
      runs.map((run) =>
        run._tag === "Unfurls"
          ? run.unfurls.map(({ unfurl: entry }) => entry.url)
          : run.attachment._tag
      )
    ).toEqual([
      ["https://a.com", "https://b.com"],
      "MessageShare",
      ["https://c.com", "https://a.com"],
    ]);
    expect(new Set(runs.map((run) => run.key)).size).toBe(3);
  });
});
