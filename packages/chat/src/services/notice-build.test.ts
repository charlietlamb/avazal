import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { DEFAULT_CHAT_PREFERENCES } from "@avazal/schema/chat/messages/saved";
import { noticeSettingsWith } from "@avazal/schema/chat/notices/notice-settings";
import type { SentNotice } from "../ports/sent-notices";
import { messagePreview, sentNotice } from "./notice-build";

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

describe("sentNotice", () => {
  const sent = (reason: SentNotice["reason"]): SentNotice => ({
    id: `arcp_${reason}`,
    reason,
    title: "Needs you",
    body: "From Avazal",
    place: null,
    path: "/",
    at: new Date(0),
  });

  test("NT-17: each notice follows its own kind's row, so urgent ignores the agent row", () => {
    const agentOff = {
      ...DEFAULT_CHAT_PREFERENCES,
      notices: noticeSettingsWith(
        noticeSettingsWith(
          DEFAULT_CHAT_PREFERENCES.notices,
          "agent",
          "desktop",
          false
        ),
        "agent",
        "inApp",
        false
      ),
    };
    expect(sentNotice(sent("agent"), agentOff)).toEqual([]);
    expect(sentNotice(sent("urgent"), agentOff)).toEqual([
      { ...sent("urgent"), delivery: "native", inApp: true },
    ]);

    const urgentOff = {
      ...DEFAULT_CHAT_PREFERENCES,
      notices: noticeSettingsWith(
        noticeSettingsWith(
          DEFAULT_CHAT_PREFERENCES.notices,
          "urgent",
          "desktop",
          false
        ),
        "urgent",
        "inApp",
        false
      ),
    };
    expect(sentNotice(sent("urgent"), urgentOff)).toEqual([]);
    expect(sentNotice(sent("agent"), urgentOff)).toHaveLength(1);
  });
});
