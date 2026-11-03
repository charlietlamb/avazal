import { describe, expect, test } from "bun:test";
import { Duration, Effect, Layer, Logger, LogLevel } from "effect";
import { slackPacerLayer } from "./pacer";
import { channelSectionsTask } from "./slack-channel-sections";
import { makeFakeServer, makeFakeSlack } from "./slack-fake";
import { SlackSnapshotSync, slackSnapshotSyncLayer } from "./snapshot-sync";
import { SlackWebLive } from "./web-api";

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

const run = (sections: readonly Record<string, unknown>[]) => {
  const slack = makeFakeSlack({ channels: [], sections });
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
    Layer.provide(server.layer)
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
});
