import { describe, expect, test } from "bun:test";
import { DEFAULT_CHAT_PREFERENCES } from "@avazal/schema/chat/messages/saved";
import { DEFAULT_NOTICE_SETTINGS } from "@avazal/schema/chat/notices/notice-settings";
import { SettingsUpdateInput } from "@avazal/schema/public/assistant";
import { Either, Schema } from "effect";
import { settingsPatch } from "../../src/public/handlers/assistant/settings";

const decode = Schema.decodeUnknownEither(SettingsUpdateInput);

describe("settings_update", () => {
  test.each([
    { notices: { urgent: { slackDm: true, desktop: false } } },
    { notices: { mention: { slackDm: true } } },
    { notices: { agent: { inApp: false } } },
    { notices: { urgent: { slackOpen: true } } },
    { keywords: ["deploy"] },
    { density: "compact" },
  ])("AK-13: %j is rejected by the narrowed schema", (input) => {
    expect(Either.isLeft(decode(input))).toBe(true);
  });

  test("accepts the two Slack DM switches, reaction signals and the default agent", () => {
    expect(
      Either.isRight(
        decode({
          notices: { urgent: { slackDm: true }, agent: { slackDm: false } },
          defaultAgent: null,
        })
      )
    ).toBe(true);
  });

  test("changes only slackDm on the named kinds and keeps every other channel", () => {
    const current = {
      ...DEFAULT_CHAT_PREFERENCES,
      notices: {
        ...DEFAULT_NOTICE_SETTINGS,
        urgent: {
          desktop: false,
          inApp: true,
          slackOpen: false,
          slackDm: false,
        },
      },
    };
    const patch = settingsPatch(current, {
      notices: { urgent: { slackDm: true } },
    });
    expect(patch).toEqual({
      notices: {
        ...current.notices,
        urgent: {
          desktop: false,
          inApp: true,
          slackOpen: false,
          slackDm: true,
        },
      },
    });
  });

  test("leaves notices out of the patch when the input has none", () => {
    expect(
      settingsPatch(DEFAULT_CHAT_PREFERENCES, { defaultAgent: null })
    ).toEqual({ defaultAgent: null });
  });
});
