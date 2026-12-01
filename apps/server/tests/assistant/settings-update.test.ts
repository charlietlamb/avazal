import { describe, expect, test } from "bun:test";
import {
  type ChatPreferences,
  type ChatPreferencesPatch,
  DEFAULT_CHAT_PREFERENCES,
} from "@avazal/schema/chat/messages/saved";
import { DEFAULT_NOTICE_SETTINGS } from "@avazal/schema/chat/notices/notice-settings";
import { SettingsPatch } from "@avazal/schema/public/settings";
import { Effect, Either, Schema } from "effect";
import type { InternalClient } from "../../src/public/internal-api";
import {
  readSettings,
  writeSettings,
} from "../../src/public/settings/sections";

const decode = Schema.decodeUnknownEither(SettingsPatch);

const assistant = (value: unknown) => decode({ assistant: value });

const clientWith = (current: ChatPreferences) => {
  const saved: ChatPreferencesPatch[] = [];
  const api = {
    chatSaved: {
      preferences: () => Effect.succeed(current),
      setPreferences: ({ payload }: { payload: ChatPreferencesPatch }) =>
        Effect.sync(() => {
          saved.push(payload);
        }),
    },
    drafts: {
      settings: () => Effect.fail("mail is off"),
      updateSettings: () => Effect.void,
    },
    scheduling: {
      preferences: () => Effect.fail("calendar is off"),
      updatePreferences: () => Effect.void,
    },
    calendar: {
      listCalendars: () =>
        Effect.succeed([
          { id: "cal_a", selected: true },
          { id: "cal_b", selected: false },
        ]),
      selectCalendars: () => Effect.void,
    },
  } as unknown as InternalClient;
  return { api, saved };
};

const withUrgentDmOff: ChatPreferences = {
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

describe("settings_update", () => {
  test.each([
    { notices: { urgent: { slackDm: true, desktop: false } } },
    { notices: { mention: { slackDm: true } } },
    { notices: { agent: { inApp: false } } },
    { notices: { urgent: { slackOpen: true } } },
    { keywords: ["deploy"] },
    { density: "compact" },
  ])("AK-13: assistant %j is rejected by the narrowed schema", (input) => {
    expect(Either.isLeft(assistant(input))).toBe(true);
  });

  test("accepts the two Slack DM switches, reaction signals and the default agent", () => {
    expect(
      Either.isRight(
        assistant({
          notices: { urgent: { slackDm: true }, agent: { slackDm: false } },
          defaultAgent: null,
        })
      )
    ).toBe(true);
  });

  test("changes only slackDm on the named kinds and keeps every other channel", async () => {
    const { api, saved } = clientWith(withUrgentDmOff);
    await Effect.runPromise(
      writeSettings(api, {
        assistant: { notices: { urgent: { slackDm: true } } },
      })
    );
    expect(saved).toEqual([
      {
        notices: {
          ...withUrgentDmOff.notices,
          urgent: {
            desktop: false,
            inApp: true,
            slackOpen: false,
            slackDm: true,
          },
        },
      },
    ]);
  });

  test("leaves notices out of the patch when the input has none", async () => {
    const { api, saved } = clientWith(DEFAULT_CHAT_PREFERENCES);
    await Effect.runPromise(
      writeSettings(api, { assistant: { defaultAgent: null } })
    );
    expect(saved).toEqual([{ defaultAgent: null }]);
  });

  test("a patch with no sections writes nothing", async () => {
    const { api, saved } = clientWith(DEFAULT_CHAT_PREFERENCES);
    await Effect.runPromise(writeSettings(api, {}));
    expect(saved).toEqual([]);
  });

  test("reads every section: off services are null, shown calendars and Slack DM switches are listed", async () => {
    const { api } = clientWith(withUrgentDmOff);
    const settings = await Effect.runPromise(readSettings(api, undefined));
    expect(settings.drafting).toBeNull();
    expect(settings.availability).toBeNull();
    expect(settings.calendars).toEqual({ shown: ["cal_a"] });
    expect(settings.assistant.notices).toEqual({
      urgent: { slackDm: false },
      agent: { slackDm: DEFAULT_NOTICE_SETTINGS.agent.slackDm },
    });
  });
});
