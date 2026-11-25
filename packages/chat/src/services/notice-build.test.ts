import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { messagePreview } from "./notice-build";

const message = (fields: Partial<ChatMessage>) =>
  ({ attachments: [], files: [], ...fields }) as ChatMessage;

const file = (name: string, title: string | null = null) =>
  ({ name, title }) as ChatMessage["files"][number];

describe("messagePreview", () => {
  test("prefers the message text", () => {
    expect(messagePreview(message({}), " ship it ")).toBe("ship it");
  });

  test("falls back to a shared message or link when there is no text", () => {
    expect(
      messagePreview(
        message({
          attachments: [
            {
              _tag: "MessageShare",
              conversationExternalId: ExternalId.make("C1"),
              messageId: ExternalId.make("1"),
              preview: { authorName: "Maya", text: "Deploy is done" },
            },
          ],
        }),
        ""
      )
    ).toBe("Deploy is done");
    expect(
      messagePreview(
        message({
          attachments: [
            {
              _tag: "Unfurl",
              url: "https://example.com",
              title: null,
              text: null,
              imageUrl: null,
              imageSize: null,
              service: null,
              serviceIconUrl: null,
            },
          ],
        }),
        ""
      )
    ).toBe("https://example.com");
  });

  test("names a lone file and counts several", () => {
    expect(
      messagePreview(message({ files: [file("shot.png", "Screenshot")] }), "")
    ).toBe("Screenshot");
    expect(
      messagePreview(message({ files: [file("a.png"), file("b.png")] }), "")
    ).toBe("2 files");
    expect(messagePreview(message({}), "")).toBe("");
  });
});
