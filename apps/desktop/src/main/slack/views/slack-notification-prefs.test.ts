import { expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import { SlackSidebarSnapshot } from "@avazal/schema/chat/sidebar/sections";
import { FastCheck, Option, Schema } from "effect";
import {
  mutedIn,
  NotificationPrefs,
  notificationSettings,
} from "./slack-notification-prefs";

const read = Schema.decodeUnknownSync(NotificationPrefs);
const snapshotRoundTrip = Schema.decodeUnknownSync(
  Schema.parseJson(SlackSidebarSnapshot)
);

test("Slack notification prefs survive object and JSON encodings and the sidebar wire contract", () => {
  const levelNames = {
    everything: "all",
    mentions_dms: "mentions",
    mentions: "mentions",
    mention: "mentions",
    nothing: "nothing",
    default: undefined,
    future_level: undefined,
  } as const;
  const level = FastCheck.constantFrom<keyof typeof levelNames>(
    "everything",
    "mentions_dms",
    "mentions",
    "mention",
    "nothing",
    "default",
    "future_level"
  );
  const wireChannel = FastCheck.record({
    desktop: level.filter((wire) => wire !== "future_level"),
    desktop_push_enabled: FastCheck.boolean(),
    muted: FastCheck.boolean(),
    follow_all_threads: FastCheck.boolean(),
    suppress_at_channel: FastCheck.boolean(),
  });

  FastCheck.assert(
    FastCheck.property(
      level,
      FastCheck.boolean(),
      FastCheck.boolean(),
      FastCheck.array(wireChannel, { maxLength: 30 }),
      (globalLevel, globalPush, threads, entries) => {
        const channels = Object.fromEntries(
          entries.map((entry, i) => [`C0QAFUZZ${i}`, entry])
        );
        const payload = {
          global: {
            global_desktop: globalLevel,
            global_desktop_push_enabled: globalPush,
            global_mpdm_desktop: "mentions_dms",
            threads_everything: threads,
            global_keywords: " outage, , Équipe, #on-call ",
          },
          channels,
        };
        const expected = {
          notifyAbout: levelNames[globalLevel],
          desktopPush: globalPush,
          groupDmNotifyAbout: "mentions" as const,
          threadReplies: threads,
          keywords: ["outage", "Équipe", "#on-call"],
          channels: Object.entries(channels).map(([conversationId, entry]) => ({
            conversationId,
            notifyAbout: levelNames[entry.desktop],
            desktopPush: entry.desktop_push_enabled,
            followAllThreads: entry.follow_all_threads,
            suppressBroadcasts: entry.suppress_at_channel,
          })),
        };
        const muted = Object.keys(channels)
          .filter((id) => channels[id]?.muted)
          .map((id) => ExternalId.make(id));
        for (const wire of [payload, JSON.stringify(payload)]) {
          const parsed = read(wire);
          expect(mutedIn(parsed)).toEqual(Option.some(muted));
          expect(notificationSettings(parsed)).toEqual(Option.some(expected));
          expect(
            snapshotRoundTrip(
              JSON.stringify({
                memberId: "U0QA",
                lastUpdated: 0,
                sections: [],
                muted: Option.getOrUndefined(mutedIn(parsed)),
                notifications: Option.getOrUndefined(
                  notificationSettings(parsed)
                ),
              })
            ).notifications
          ).toEqual({
            ...expected,
            channels: expected.channels.map((channel) => ({
              ...channel,
              conversationId: ExternalId.make(channel.conversationId),
            })),
          });
        }
      }
    ),
    { seed: 117_933, numRuns: 300 }
  );
});

test.each([
  [null],
  [[]],
  ["not a channel map"],
  [{ C1: [] }],
  [{ C1: { muted: null } }],
  [{ "": { muted: true } }],
])("does not treat malformed channel preferences (%j) as a complete mute set", (channels) => {
  expect(mutedIn(read({ channels }))).toEqual(Option.none());
});

test("distinguishes missing channel preferences from a complete empty override list", () => {
  const global = { global_desktop_push_enabled: false };
  expect(
    Option.getOrThrow(notificationSettings(read({ global }))).channels
  ).toBeUndefined();
  expect(
    Option.getOrThrow(
      notificationSettings(read({ global, channels: { C1: [] } }))
    ).channels
  ).toBeUndefined();
  expect(
    Option.getOrThrow(notificationSettings(read({ channels: {} }))).channels
  ).toEqual([]);
});

test.each([
  [{ desktop: null }],
  [{ desktop: "future_level" }],
  [{ desktop_push_enabled: "true" }],
  [{ follow_all_threads: null }],
  [{ suppress_at_channel: 0 }],
])("does not replace a complete override list with malformed channel settings (%j)", (channel) => {
  const prefs = read({
    global: { global_desktop: "mentions" },
    channels: {
      C1: { desktop: "everything" },
      C2: { ...channel, muted: true },
    },
  });
  expect(Option.getOrThrow(notificationSettings(prefs)).notifyAbout).toBe(
    "mentions"
  );
  expect(
    Option.getOrThrow(notificationSettings(prefs)).channels
  ).toBeUndefined();
  expect(mutedIn(prefs)).toEqual(Option.some([ExternalId.make("C2")]));
});
