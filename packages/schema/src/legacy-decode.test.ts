import { describe, expect, test } from "bun:test";
import { Arbitrary, FastCheck, Schema } from "effect";
import { Notify } from "./ambient/effects";
import { ChatPreferences, SavedSource } from "./chat/messages/saved";
import {
  DEFAULT_NOTICE_SETTINGS,
  NoticeSettings,
} from "./chat/notices/notice-settings";

const roundTrips = <A, I>(
  schema: Schema.Schema<A, I>,
  generated: (value: A) => boolean = () => true
) => {
  const encode = Schema.encodeSync(schema);
  const decode = Schema.decodeUnknownSync(schema);
  FastCheck.assert(
    FastCheck.property(
      Arbitrary.make(Schema.typeSchema(schema)).filter(generated),
      (value) => {
        expect(decode(encode(value))).toEqual(value);
      }
    ),
    { numRuns: 200 }
  );
};

const withoutProtoKey = (prefs: ChatPreferences) =>
  !Object.hasOwn(prefs.keybindings, "__proto__");

const LEGACY_NOTIFY = {
  _tag: "Notify",
  conversationId: "chcv_legacy",
  messageId: "1795366528.936000",
  who: "mem_1",
  template: "needs_you",
};

describe("legacy decode", () => {
  test("a receipt Notify with conversationId and messageId reads as the message subject the writer stores (LG-01)", () => {
    const notify = Schema.decodeUnknownSync(Notify)(LEGACY_NOTIFY);
    expect(notify.subject).toEqual({
      _tag: "Avazal",
      id: "chcv_legacy",
      message: "1795366528.936000",
      thread: null,
    });
    const encoded = Schema.encodeSync(Notify)(notify);
    expect(
      Schema.encodeSync(Notify)(Schema.decodeUnknownSync(Notify)(encoded))
    ).toEqual(encoded);
  });

  test("a preferences cell without the new fields gets their defaults (LG-03)", () => {
    const prefs = Schema.decodeUnknownSync(ChatPreferences)({
      density: "compact",
    });
    expect(prefs.density).toBe("compact");
    expect(prefs.defaultAgent).toBeNull();
    expect(prefs.reactionSignals).toEqual(
      Schema.decodeSync(ChatPreferences)({}).reactionSignals
    );
    expect(prefs.notices).toEqual(DEFAULT_NOTICE_SETTINGS);
  });

  test("notice settings stored without slackDm take each kind's default (LG-04)", () => {
    const settings = Schema.decodeUnknownSync(NoticeSettings)({
      agent: { desktop: false, inApp: true, slackOpen: false },
      mention: { desktop: true, inApp: false, slackOpen: true },
    });
    expect(settings.agent).toEqual({
      desktop: false,
      inApp: true,
      slackOpen: false,
      slackDm: true,
    });
    expect(settings.mention.slackDm).toBe(false);
    expect(settings.urgent).toEqual(DEFAULT_NOTICE_SETTINGS.urgent);
  });

  test("slack and avazal draft and later rows still decode (LG-06)", () => {
    const decode = Schema.decodeUnknownSync(SavedSource);
    expect(decode("slack")).toBe("slack");
    expect(decode("avazal")).toBe("avazal");
    expect(decode("assistant")).toBe("assistant");
  });

  test("decode after encode is the identity for every new transform (LG-09)", () => {
    roundTrips(Notify);
    roundTrips(NoticeSettings);
    roundTrips(ChatPreferences, withoutProtoKey);
  });
});
