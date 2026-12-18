import { describe, expect, test } from "bun:test";
import { ExternalId } from "../../chat/ids";
import type { MessageAuthor } from "../../chat/messages/message";
import { plainRichText, type RichText } from "../../chat/messages/rich-text";
import { type VendorReply, vendorSessionIn } from "./vendor-reply";

const app = (appId: string): MessageAuthor => ({
  _tag: "App",
  appId: ExternalId.make(appId),
  name: "Agent",
  iconUrl: null,
  iconEmoji: null,
  memberId: ExternalId.make("U0AGENT"),
});

const reply = (
  author: MessageAuthor,
  content: RichText,
  attachments: readonly unknown[] = []
): VendorReply => ({ author, content, attachments });

const SESSION = "0123456789abcdef0123456789abcdef";
const DEVIN_URL = `https://app.devin.ai/sessions/${SESSION}?ts=1794581321365&event=AaHVYdaVcjC6AqUT`;

const devinReply: RichText = {
  blocks: [
    {
      _tag: "Section",
      inlines: [
        { _tag: "Text", text: "Hello from Devin! " },
        { _tag: "Link", url: DEVIN_URL, text: "[↗︎]" },
      ],
    },
  ],
} as RichText;

const buttons = (url: string) => ({
  _tag: "ProviderBlocks",
  provider: "slack",
  payload: [
    {
      type: "actions",
      elements: [
        { type: "button", text: { type: "plain_text", text: "Open" }, url },
      ],
    },
  ],
});

describe("vendorSessionIn", () => {
  test("finds the session in Devin's own Slack reply", () => {
    expect(vendorSessionIn(reply(app("A06A3TU8H39"), devinReply))).toEqual({
      harness: "devin",
      mirror: false,
      sessionId: SESSION,
      url: DEVIN_URL,
    });
  });

  test("ignores the same link posted by a person", () => {
    expect(
      vendorSessionIn(
        reply({ _tag: "Member", memberId: ExternalId.make("U1") }, devinReply)
      )
    ).toBeNull();
  });

  test("ignores a Devin link posted by another app", () => {
    expect(vendorSessionIn(reply(app("A0OTHER"), devinReply))).toBeNull();
  });

  test("ignores replies without a session link", () => {
    expect(
      vendorSessionIn(
        reply(
          app("A06A3TU8H39"),
          plainRichText(
            "See https://app.devin.ai/settings and https://evil.test/app.devin.ai/sessions/0123456789abcdef0123456789abcdef"
          )
        )
      )
    ).toBeNull();
  });

  test.each([
    [
      "capy",
      "https://capy.ai/thread/jam_01AAAAAAAAAAAAAAAAAAAAAAAA",
      "jam_01AAAAAAAAAAAAAAAAAAAAAAAA",
      false,
    ],
    [
      "cursor",
      "https://cursor.com/agents/bc-0f2c3a1e-1234-4abc-9def-0123456789ab",
      "bc-0f2c3a1e-1234-4abc-9def-0123456789ab",
      false,
    ],
    [
      "cursor",
      "https://cursor.com/agents?id=bc-0f2c3a1e-1234-4abc-9def-0123456789ab&tab=chat",
      "bc-0f2c3a1e-1234-4abc-9def-0123456789ab",
      false,
    ],
    [
      "claude",
      "https://claude.ai/code/session_01AbCdEf234",
      "session_01AbCdEf234",
      true,
    ],
    [
      "codex",
      "https://chatgpt.com/codex/tasks/task_e_0123456789abcdef",
      "task_e_0123456789abcdef",
      true,
    ],
    [
      "codex",
      "https://chatgpt.com/codex/cloud/tasks/task_e_0123456789abcdef?tab=diff",
      "task_e_0123456789abcdef",
      true,
    ],
  ] as const)("reads a %s link from the reply text", (harness, url, sessionId, mirror) => {
    expect(
      vendorSessionIn(
        reply(app("A0ANY"), plainRichText(`Working on it: ${url}`))
      )
    ).toEqual({ harness, mirror, sessionId, url });
  });

  test("reads a session link from a Slack button", () => {
    const url =
      "https://cursor.com/agents/bc-0f2c3a1e-1234-4abc-9def-0123456789ab";
    expect(
      vendorSessionIn(
        reply(app("A0CURSOR"), plainRichText("Cursor is working"), [
          buttons(url),
        ])
      )
    ).toMatchObject({ harness: "cursor", url });
  });

  test("ignores look-alike hosts", () => {
    expect(
      vendorSessionIn(
        reply(
          app("A0ANY"),
          plainRichText(
            "https://claude.ai.evil.test/code/session_01 https://evilcursor.com/agents/bc-1 https://chatgpt.com.evil/codex/tasks/task_e_1"
          )
        )
      )
    ).toBeNull();
  });
});
