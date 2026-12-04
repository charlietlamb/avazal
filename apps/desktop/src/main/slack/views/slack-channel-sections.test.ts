import { describe, expect, test } from "bun:test";
import { SIDEBAR_SNAPSHOT_MAX_CONVERSATIONS } from "@avazal/schema/chat/sidebar/sections";
import { Duration, Effect, Layer, Logger, LogLevel } from "effect";
import {
  SlackSnapshotSync,
  slackSnapshotSyncLayer,
} from "../import/sync/snapshot-sync";
import {
  type FakeSlackOptions,
  makeFakeServer,
  makeFakeSlack,
  ts,
} from "../slack-fake";
import { slackPacerLayer } from "../transport/pacer";
import { SlackWebLive } from "../transport/web-api";
import { channelSectionsTask } from "./slack-channel-sections";

const wire = (
  id: string,
  type: string,
  next: string | null,
  extra: Record<string, unknown> = {}
) => ({
  channel_section_id: id,
  type,
  name: "",
  emoji: "",
  next_channel_section_id: next,
  last_updated: 1,
  is_redacted: false,
  channel_ids_page: { channel_ids: [], count: 0 },
  ...extra,
});

const run = (
  sections: readonly Record<string, unknown>[],
  extra: Partial<FakeSlackOptions> = {}
) => {
  const slack = makeFakeSlack({ channels: [], sections, ...extra });
  const server = makeFakeServer({ channels: [] });
  const layer = slackSnapshotSyncLayer([channelSectionsTask]).pipe(
    Layer.provide(
      SlackWebLive.pipe(
        Layer.provide(slack.transport),
        Layer.provide(
          slackPacerLayer({ interval: Duration.zero, jitter: Duration.zero })
        )
      )
    ),
    Layer.provide([server.layer, server.imports])
  );
  return Effect.runPromise(
    Effect.flatMap(SlackSnapshotSync, (sync) => sync.syncNow).pipe(
      Effect.provide(layer),
      Logger.withMinimumLogLevel(LogLevel.Error)
    )
  ).then((outcomes) => ({ outcomes, pushed: server.sidebarSnapshots }));
};

describe("slack channel sections", () => {
  test("pushes sections in Slack's linked-list order with clean fields", async () => {
    const { outcomes, pushed } = await run([
      wire("S3", "direct_messages", null, { name: "Direct messages" }),
      wire("S1", "stars", "S2"),
      wire("S2", "standard", "S4", {
        name: "Launch",
        emoji: ":rocket:",
        channel_ids_page: { channel_ids: ["C1", "D1"], count: 2 },
      }),
      wire("S4", "salesforce_records", "S5"),
      wire("S5", "channels", "S3", { is_redacted: true }),
    ]);
    expect(outcomes).toEqual([
      { teamId: "T1", task: "channelSections", status: "synced" },
    ]);
    expect(pushed).toEqual([
      {
        memberId: "U1",
        lastUpdated: 1_800_000_000,
        activity: [],
        sections: [
          {
            externalId: "S1",
            type: "stars",
            name: null,
            emoji: null,
            conversationIds: [],
          },
          {
            externalId: "S2",
            type: "standard",
            name: "Launch",
            emoji: ":rocket:",
            conversationIds: ["C1", "D1"],
          },
          {
            externalId: "S4",
            type: "unknown",
            name: null,
            emoji: null,
            conversationIds: [],
          },
          {
            externalId: "S3",
            type: "direct_messages",
            name: "Direct messages",
            emoji: null,
            conversationIds: [],
          },
        ],
      },
    ]);
  });

  test("a broken or cyclic list keeps every section once", async () => {
    const { pushed } = await run([
      wire("A", "channels", "B"),
      wire("B", "direct_messages", "A"),
    ]);
    expect(pushed[0]?.sections.map((section) => section.externalId)).toEqual([
      "A",
      "B",
    ]);
  });

  test("adds Slack's sidebar filter and each conversation's last activity", async () => {
    const { pushed } = await run([wire("S1", "channels", null)], {
      channels: [
        { id: "C1", messages: [ts(5), ts(1)] },
        { id: "C2", messages: [] },
      ],
      prefs: {
        sidebar_behavior: "hide_inactive_channels",
        hide_muted_channels_from_sidebar: true,
      },
    });
    expect([pushed[0]?.prefs, pushed[0]?.activity]).toEqual([
      { filter: "active", hideMuted: true, boostMentions: true },
      [{ conversationId: "C1", latestAt: "2027-01-15T08:00:05.000Z" }],
    ]);
  });

  test("lists the bots Slack treats as agents and Slack's agents-in-Apps choice", async () => {
    const { pushed } = await run([], {
      prefs: { sidebar_behavior: "", hide_agents_in_dm_list: true },
      users: [
        { id: "U1", is_bot: true, agent_status: "consistently_an_agent" },
        { id: "U2", is_bot: true, agent_status: "not_an_agent" },
        { id: "U3", agent_status: "consistently_an_agent" },
        { id: "U4" },
      ],
    });
    expect(pushed[0]?.prefs).toEqual({
      filter: "all",
      hideMuted: false,
      boostMentions: true,
      agentsInApps: true,
      agents: ["U1"],
    });
  });

  test("carries Slack's muted channels, from the JSON string prefs.get returns", async () => {
    const { pushed } = await run([], {
      prefs: {
        all_notifications_prefs: JSON.stringify({
          channels: { C1: { muted: true }, C2: { muted: false } },
          global: {},
        }),
      },
    });
    expect(pushed[0]?.muted).toEqual(["C1"]);
  });

  test("imports current Slack notification settings without requiring every global field", async () => {
    const { pushed } = await run([], {
      prefs: {
        all_notifications_prefs: JSON.stringify({
          global: {
            global_desktop_push_enabled: false,
            threads_everything: false,
            global_keywords: " outage, , 日本語, #ops ",
          },
          channels: {
            C1: { desktop: "mentions_dms", desktop_push_enabled: true },
            C2: { desktop: "nothing", muted: true },
            C3: { desktop: "everything", suppress_at_channel: true },
            C4: { desktop: "default", follow_all_threads: true },
            C5: { mobile: "nothing" },
          },
        }),
      },
    });
    expect(pushed[0]?.notifications).toEqual({
      desktopPush: false,
      threadReplies: false,
      keywords: ["outage", "日本語", "#ops"],
      channels: [
        { conversationId: "C1", notifyAbout: "mentions", desktopPush: true },
        { conversationId: "C2", notifyAbout: "nothing" },
        { conversationId: "C3", notifyAbout: "all", suppressBroadcasts: true },
        { conversationId: "C4", followAllThreads: true },
      ],
    });
    expect(pushed[0]?.muted).toEqual(["C2"]);
  });

  test("ignores malformed notification JSON without dropping sidebar prefs", async () => {
    const { pushed } = await run([], {
      prefs: {
        sidebar_behavior: "hide_read_channels",
        all_notifications_prefs: "{",
      },
    });
    expect(pushed[0]?.prefs?.filter).toBe("unreads");
    expect(pushed[0]?.notifications).toBeUndefined();
    expect(pushed[0]?.muted).toBeUndefined();
  });

  test("does not clear mutes from an incomplete notification response", async () => {
    const partial = await run([], {
      prefs: {
        all_notifications_prefs: { global: { global_desktop: "mentions_dms" } },
      },
    });
    const malformed = await run([], {
      prefs: {
        all_notifications_prefs: {
          global: { global_desktop: "mentions_dms", global_keywords: null },
          channels: {
            C1: { desktop: "everything", muted: "unknown" },
            C2: null,
          },
        },
      },
    });
    expect(partial.pushed[0]?.muted).toBeUndefined();
    expect(malformed.pushed[0]?.muted).toBeUndefined();
    expect(malformed.pushed[0]?.notifications?.notifyAbout).toBe("mentions");
    expect(malformed.pushed[0]?.notifications?.channels).toBeUndefined();
    const empty = await run([], {
      prefs: { all_notifications_prefs: { channels: {} } },
    });
    expect(empty.pushed[0]?.muted).toEqual([]);
  });

  test("does not send an incomplete replacement for oversized Slack channel settings", async () => {
    const channels = Object.fromEntries(
      Array.from({ length: SIDEBAR_SNAPSHOT_MAX_CONVERSATIONS + 1 }, (_, i) => [
        `C0QABIG${i}`,
        { muted: true, desktop: "everything" },
      ])
    );
    const { pushed } = await run([], {
      prefs: {
        all_notifications_prefs: {
          global: { global_desktop: "everything" },
          channels,
        },
      },
    });
    expect(pushed[0]?.muted).toBeUndefined();
    expect(pushed[0]?.notifications?.notifyAbout).toBe("all");
    expect(pushed[0]?.notifications?.channels).toBeUndefined();
    const withoutGlobal = await run([], {
      prefs: { all_notifications_prefs: { channels } },
    });
    expect(withoutGlobal.pushed[0]?.notifications).toBeUndefined();
  });

  test("leaves muted out when Slack doesn't send notification prefs", async () => {
    const { pushed } = await run([], { prefs: { sidebar_behavior: "" } });
    expect(pushed[0]?.muted).toBeUndefined();
  });

  test("maps every Slack filter and leaves unknown or unreadable ones out", async () => {
    const filterOf = async (prefs?: Record<string, unknown>) =>
      (await run([], prefs === undefined ? {} : { prefs })).pushed[0]?.prefs;
    expect(
      await Promise.all([
        filterOf({ sidebar_behavior: "" }),
        filterOf({ sidebar_behavior: "hide_read_channels" }),
        filterOf({ sidebar_behavior: "show_mentions_only" }),
        filterOf({ sidebar_behavior: "something_new" }),
        filterOf(),
      ])
    ).toEqual([
      { filter: "all", hideMuted: false, boostMentions: true },
      { filter: "unreads", hideMuted: false, boostMentions: true },
      { filter: "mentions", hideMuted: false, boostMentions: true },
      undefined,
      undefined,
    ]);
  });

  test("a section's own filter only counts once Slack switched to per-section filters", async () => {
    const filtersOf = async (behavior: string) =>
      (
        await run([wire("S1", "channels", null)], {
          prefs: {
            sidebar_behavior: behavior,
            channel_sections: JSON.stringify({ S1: { sidebar: "hid" } }),
          },
        })
      ).pushed[0]?.sections.map((section) => section.filter);
    expect(
      await Promise.all([
        filtersOf("hide_inactive_channels"),
        filtersOf("hide_read_channels_unless_starred"),
      ])
    ).toEqual([[undefined], ["unreads"]]);
  });

  test("fills Starred from stars.list and carries each section's sort, filter and collapse", async () => {
    const { pushed } = await run(
      [
        wire("S1", "stars", "S2"),
        wire("S2", "standard", "S3", {
          name: "Projects",
          channel_ids_page: { channel_ids: ["C2", "C3"], count: 2 },
        }),
        wire("S3", "channels", "S4"),
        wire("S4", "direct_messages", null),
      ],
      {
        stars: ["C1", "D1", "C1"],
        prefs: {
          sidebar_behavior: "hide_read_channels_unless_starred",
          boost_mentions: false,
          channel_sections: JSON.stringify({
            S2: { sidebar: "all", sort: "recent" },
            S3: { sidebar: "hid", sort: "default" },
            S4: { sidebar: "active", sort: "priority", c: "1" },
            gone: { sidebar: "active" },
          }),
        },
      }
    );
    expect(pushed[0]?.prefs).toEqual({
      filter: "unreads",
      hideMuted: false,
      boostMentions: false,
    });
    expect(
      pushed[0]?.sections.map(
        ({ externalId, conversationIds, sort, filter, collapsed }) => ({
          externalId,
          conversationIds,
          sort,
          filter,
          collapsed,
        })
      )
    ).toEqual([
      {
        externalId: "S1",
        conversationIds: ["C1", "D1"],
        sort: undefined,
        filter: undefined,
        collapsed: undefined,
      },
      {
        externalId: "S2",
        conversationIds: ["C2", "C3"],
        sort: "recent",
        filter: "all",
        collapsed: undefined,
      },
      {
        externalId: "S3",
        conversationIds: [],
        sort: "alphabetical",
        filter: "unreads",
        collapsed: undefined,
      },
      {
        externalId: "S4",
        conversationIds: [],
        sort: "priority",
        filter: "active",
        collapsed: true,
      },
    ]);
  });
});
