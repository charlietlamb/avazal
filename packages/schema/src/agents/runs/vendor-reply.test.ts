import { describe, expect, test } from "bun:test";
import { ExternalId } from "../../chat/ids";
import type { MessageAuthor } from "../../chat/messages/message";
import { plainRichText, type RichText } from "../../chat/messages/rich-text";
import { vendorSessionIn } from "./vendor-reply";

const app = (appId: string): MessageAuthor => ({
  _tag: "App",
  appId: ExternalId.make(appId),
  name: "Devin",
  iconUrl: null,
  iconEmoji: null,
  memberId: null,
});

const SESSION = "12d32a4bffef408092f178dae82f3a1f";

const devinReply: RichText = {
  blocks: [
    {
      _tag: "Section",
      inlines: [
        { _tag: "Text", text: "Hello from Devin! " },
        {
          _tag: "Link",
          url: `https://app.devin.ai/sessions/${SESSION}?ts=1794581321365&event=AaHVYdaVcjC6AqUT`,
          text: "[↗︎]",
        },
      ],
    },
  ],
} as RichText;

describe("vendorSessionIn", () => {
  test("finds the session in Devin's own Slack reply", () => {
    expect(vendorSessionIn(app("A06A3TU8H39"), devinReply)).toEqual({
      harness: "devin",
      sessionId: SESSION,
    });
  });

  test("ignores the same link posted by a person", () => {
    expect(
      vendorSessionIn(
        { _tag: "Member", memberId: ExternalId.make("U1") },
        devinReply
      )
    ).toBeNull();
  });

  test("ignores the link from another app", () => {
    expect(vendorSessionIn(app("A0OTHER"), devinReply)).toBeNull();
  });

  test("ignores Devin replies without a session link", () => {
    expect(
      vendorSessionIn(
        app("A06A3TU8H39"),
        plainRichText(
          "See https://app.devin.ai/settings and https://evil.test/app.devin.ai/sessions/0123456789abcdef0123456789abcdef"
        )
      )
    ).toBeNull();
  });

  test("reads a bare link in the text", () => {
    expect(
      vendorSessionIn(
        app("A0SCRIPTED"),
        plainRichText(
          "Working on it https://agents.avazal.test/runs/fake_arun_1"
        )
      )
    ).toEqual({ harness: "fake", sessionId: "fake_arun_1" });
  });
});
