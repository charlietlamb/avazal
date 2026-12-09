import { describe, expect, test } from "bun:test";
import type { SlackReadMark } from "@avazal/schema/chat/api/realtime";
import { ChatWorkspaceWireId } from "@avazal/schema/chat/ids";
import type { SlackEphemeralEvent } from "@avazal/schema/desktop/slack/slack-command-requests";
import {
  Duration,
  Effect,
  Layer,
  Logger,
  LogLevel,
  Queue,
  Stream,
  TestClock,
  TestContext,
} from "effect";
import { SlackSnapshotSync } from "../import/sync/snapshot-sync";
import { makeFakeServer, makeFakeSlack } from "../slack-fake";
import { slackPacerLayer } from "../transport/pacer";
import { SlackWebLive } from "../transport/web-api";
import giphyFrames from "./fixtures/giphy-frames.json";
import { slackEphemeralsLayer } from "./slack-ephemerals";
import { SlackLive, SlackLiveLayer } from "./slack-live";
import { SlackSocket } from "./slack-socket";

const thread = "1800000001.000100";

const makeGateway = () => {
  const opened: string[] = [];
  const sent: unknown[] = [];
  let current: Queue.Queue<string> | null = null;
  const layer = Layer.succeed(
    SlackSocket,
    SlackSocket.of({
      open: (url) =>
        Effect.gen(function* () {
          const frames = yield* Queue.unbounded<string>();
          opened.push(url);
          current = frames;
          yield* Queue.offer(frames, JSON.stringify({ type: "hello" }));
          return {
            frames: Stream.fromQueue(frames, { shutdown: true }),
            send: (text: string) =>
              Effect.sync(() => {
                sent.push(JSON.parse(text));
              }),
          };
        }),
    })
  );
  const push = (frame: object) =>
    Effect.suspend(() => {
      const frames = current;
      return frames === null
        ? Effect.void
        : Effect.flatMap(Queue.isShutdown(frames), (closed) =>
            closed ? Effect.void : Queue.offer(frames, JSON.stringify(frame))
          );
    });
  const drop = Effect.suspend(() =>
    current === null ? Effect.void : Queue.shutdown(current)
  );
  return { layer, opened, sent, push, drop };
};

const giphy = {
  id: "B0CK2JGET1R",
  name: "giphy",
  app_id: "A0F827J2C",
  icons: { image_72: "https://a.slack-edge.com/giphy_72.png" },
};

const setup = (options: { readonly signedOut?: boolean } = {}) => {
  const slack = makeFakeSlack({
    channels: [],
    signedOut: options.signedOut ?? false,
    workspace: { bots: { [giphy.id]: giphy } },
  });
  const server = makeFakeServer({ channels: [] });
  const gateway = makeGateway();
  const web = SlackWebLive.pipe(
    Layer.provide(slack.transport),
    Layer.provide(
      slackPacerLayer({ interval: Duration.zero, jitter: Duration.zero })
    )
  );
  let syncs = 0;
  const taskSyncs: string[] = [];
  const snapshots = Layer.succeed(
    SlackSnapshotSync,
    SlackSnapshotSync.of({
      sync: (task) =>
        Effect.sync(() => {
          taskSyncs.push(task);
          return [];
        }),
      syncNow: Effect.sync(() => {
        syncs += 1;
        return [];
      }),
    })
  );
  const ephemerals: SlackEphemeralEvent[] = [];
  const layer = SlackLiveLayer.pipe(
    Layer.provide(snapshots),
    Layer.provide(slackEphemeralsLayer((event) => ephemerals.push(event))),
    Layer.provide(web),
    Layer.provide(server.layer),
    Layer.provide(gateway.layer)
  );
  const run = <A, E>(program: Effect.Effect<A, E, SlackLive>) =>
    Effect.runPromise(
      program.pipe(
        Effect.provide(layer),
        Effect.provide(TestContext.TestContext),
        Logger.withMinimumLogLevel(LogLevel.Error)
      )
    );
  return {
    slack,
    server,
    gateway,
    run,
    syncs: () => syncs,
    taskSyncs,
    ephemerals,
  };
};

const settle = TestClock.adjust(Duration.millis(10));

const connected = Effect.flatMap(SlackLive, (live) =>
  Effect.zipRight(live.connect, settle)
);

const [preview, shuffled, cancelled] = giphyFrames;

const imageOf = (event: SlackEphemeralEvent | undefined) =>
  event?._tag === "Shown" &&
  event.message.attachments[0]?._tag === "ProviderBlocks"
    ? (event.message.attachments[0].payload as { image_url?: string }[])[0]
        ?.image_url
    : undefined;

describe("slack ephemeral messages", () => {
  test("Giphy's preview reaches Avazal with its buttons, named after the bot Slack looks up", async () => {
    const { gateway, run, ephemerals, slack } = setup();
    await run(
      Effect.gen(function* () {
        yield* connected;
        yield* gateway.push(preview);
        yield* settle;
      })
    );
    expect(ephemerals).toMatchObject([
      {
        _tag: "Shown",
        workspaceId: "chws_1",
        conversationId: "C0CBU6N0XKK",
        threadRootId: null,
        botId: giphy.id,
        message: {
          id: preview.ts,
          author: {
            _tag: "App",
            appId: giphy.app_id,
            name: "giphy",
            iconUrl: giphy.icons.image_72,
          },
          attachments: [
            {
              _tag: "ProviderBlocks",
              payload: preview.attachments?.[0]?.blocks,
            },
          ],
        },
      },
    ]);
    expect(
      slack.calls.filter((call) => call.method === "bots.info")
    ).toHaveLength(1);
  });

  test("Shuffle replaces the preview in place and Cancel removes it", async () => {
    const { gateway, run, ephemerals, slack } = setup();
    await run(
      Effect.gen(function* () {
        yield* connected;
        yield* gateway.push(preview);
        yield* gateway.push(shuffled);
        yield* gateway.push(cancelled);
        yield* settle;
      })
    );
    expect(ephemerals.map((event) => event._tag)).toEqual([
      "Shown",
      "Shown",
      "Removed",
    ]);
    expect(ephemerals[1]).toMatchObject({ message: { id: preview.ts } });
    expect(imageOf(ephemerals[1])).not.toBe(imageOf(ephemerals[0]));
    expect(ephemerals[2]).toMatchObject({ messageId: preview.ts });
    expect(
      slack.calls.filter((call) => call.method === "bots.info")
    ).toHaveLength(1);
  });

  test("ordinary channel messages are not treated as private", async () => {
    const { gateway, run, ephemerals } = setup();
    await run(
      Effect.gen(function* () {
        yield* connected;
        yield* gateway.push({ ...preview, is_ephemeral: undefined });
        yield* settle;
      })
    );
    expect(ephemerals).toEqual([]);
  });
});

describe("slack live connection", () => {
  test("a teammate typing in Slack reaches Avazal with its channel and thread", async () => {
    const { gateway, server, run } = setup();
    await run(
      Effect.gen(function* () {
        yield* connected;
        yield* gateway.push({ type: "user_typing", channel: "C1", user: "U2" });
        yield* gateway.push({
          type: "user_typing",
          channel: "C1",
          user: "U3",
          thread_ts: thread,
        });
        yield* settle;
      })
    );
    expect(gateway.opened).toEqual(["wss://slack.test/live"]);
    expect(server.typingSeen).toEqual([
      { workspaceId: "chws_1", channelId: "C1", memberId: "U2" },
      {
        workspaceId: "chws_1",
        channelId: "C1",
        threadRootId: thread,
        memberId: "U3",
      },
    ]);
  });

  test("reading in Slack on any client reaches Avazal for channels, DMs and threads", async () => {
    const { gateway, server, run } = setup();
    const marks: readonly SlackReadMark[] = [
      { type: "channel_marked", channel: "C1", ts: thread },
      { type: "group_marked", channel: "G1", ts: thread },
      { type: "im_marked", channel: "D1", ts: thread },
      { type: "mpim_marked", channel: "G2", ts: thread },
      {
        type: "thread_marked",
        subscription: {
          channel: "C1",
          thread_ts: thread,
          last_read: thread,
          active: true,
        },
      },
    ];
    await run(
      Effect.gen(function* () {
        yield* connected;
        for (const mark of marks) {
          yield* gateway.push(mark);
        }
        yield* settle;
      })
    );
    expect(server.readMarked).toEqual(
      marks.map((event) => ({ workspaceId: "chws_1", event }))
    );
  });

  test("your own typing echoed back by Slack is not reported", async () => {
    const { gateway, server, run } = setup();
    await run(
      Effect.gen(function* () {
        yield* connected;
        yield* gateway.push({ type: "user_typing", channel: "C1", user: "U1" });
        yield* settle;
      })
    );
    expect(server.typingSeen).toEqual([]);
  });

  test("an agent's status reaches Avazal, and its clear does too", async () => {
    const { gateway, server, run } = setup();
    await run(
      Effect.gen(function* () {
        yield* connected;
        yield* gateway.push({
          type: "ai_assistant_status",
          channel_id: "C1",
          status: "is thinking...",
          bot_user_id: "UBOT",
          thread_ts: thread,
          status_type: "banner",
          loading_messages: ["Reading the thread"],
          event_ts: "1.000100",
          ts: "1.000100",
        });
        yield* gateway.push({
          type: "ai_assistant_status",
          channel_id: "C1",
          status: "",
          bot_user_id: "UBOT",
          thread_ts: thread,
          status_type: "typing",
          is_using_sessions: true,
          username: "Probe",
          event_ts: "2.000100",
        });
        yield* settle;
      })
    );
    expect(server.agentStatusSeen).toEqual([
      {
        workspaceId: "chws_1",
        channelId: "C1",
        threadRootId: thread,
        memberId: "UBOT",
        status: "is thinking...",
        loadingMessages: ["Reading the thread"],
        session: false,
        eventAt: 1000,
      },
      {
        workspaceId: "chws_1",
        channelId: "C1",
        threadRootId: thread,
        memberId: "UBOT",
        status: "",
        loadingMessages: [],
        displayName: "Probe",
        session: true,
        eventAt: 2000,
      },
    ]);
  });

  test("an old status replayed when you join a channel is not relayed", async () => {
    const { gateway, server, run } = setup();
    await run(
      Effect.gen(function* () {
        yield* connected;
        yield* TestClock.adjust(Duration.minutes(3));
        yield* gateway.push({
          type: "ai_assistant_status",
          channel_id: "C1",
          status: "is thinking...",
          bot_user_id: "UBOT",
          thread_ts: thread,
          event_ts: "1.000100",
        });
        yield* settle;
      })
    );
    expect(server.agentStatusSeen).toEqual([]);
  });

  test("typing in Avazal reaches Slack at most once every three seconds", async () => {
    const { gateway, run } = setup();
    await run(
      Effect.gen(function* () {
        const live = yield* SlackLive;
        yield* connected;
        const typing = live.typing({
          workspaceId: ChatWorkspaceWireId.make("chws_1"),
          conversationId: "C1",
          threadRootId: thread,
        });
        yield* typing;
        yield* typing;
        yield* TestClock.adjust(Duration.seconds(3));
        yield* typing;
        yield* live.typing({
          workspaceId: ChatWorkspaceWireId.make("chws_9"),
          conversationId: "C1",
          threadRootId: null,
        });
      })
    );
    const typing = gateway.sent.filter(
      (frame) => (frame as { type: string }).type === "typing"
    );
    expect(typing).toEqual([
      {
        id: expect.any(Number),
        type: "typing",
        channel: "C1",
        thread_ts: thread,
      },
      {
        id: expect.any(Number),
        type: "typing",
        channel: "C1",
        thread_ts: thread,
      },
    ]);
  });

  test("keeps the connection alive with pings and reconnects when it drops", async () => {
    const { gateway, run } = setup();
    await run(
      Effect.gen(function* () {
        yield* connected;
        yield* TestClock.adjust(Duration.seconds(30));
        yield* gateway.drop;
        yield* TestClock.adjust(Duration.seconds(5));
      })
    );
    expect(gateway.sent).toContainEqual({
      id: expect.any(Number),
      type: "ping",
    });
    expect(gateway.opened).toHaveLength(2);
  });

  test("does not connect for a signed-out session, and disconnect closes it", async () => {
    const signedOut = setup({ signedOut: true });
    await signedOut.run(connected);
    expect(signedOut.gateway.opened).toEqual([]);

    const { gateway, server, run } = setup();
    await run(
      Effect.gen(function* () {
        const live = yield* SlackLive;
        yield* connected;
        yield* live.disconnect("T1");
        yield* settle;
        yield* gateway.push({ type: "user_typing", channel: "C1", user: "U2" });
        yield* TestClock.adjust(Duration.minutes(2));
      })
    );
    expect(gateway.opened).toHaveLength(1);
    expect(server.typingSeen).toEqual([]);
  });

  test("mute and follow changes from Slack relay the explicit follow state and refresh their snapshots", async () => {
    const { gateway, run, server, syncs } = setup();
    const subscription = { channel: "C1", thread_ts: thread };
    const stamped = {
      type: "thread_subscribed",
      subscription,
      event_ts: "1800000002.000100",
    } satisfies SlackReadMark;
    const events: readonly SlackReadMark[] = [
      { type: "thread_subscribed", subscription },
      { type: "thread_unsubscribed", subscription },
      { type: "thread_subscribed", subscription },
      { type: "thread_unsubscribed", subscription },
    ];
    await run(
      Effect.gen(function* () {
        yield* connected;
        yield* gateway.push({
          type: "pref_change",
          name: "all_notifications_prefs",
          value: "{}",
        });
        yield* Effect.forEach(events, gateway.push, { discard: true });
        yield* gateway.push(stamped);
        yield* gateway.push({ type: "saved_added", saved: {}, counts: {} });
        yield* gateway.push({ type: "saved_deleted", saved: {}, counts: {} });
        yield* gateway.push({ type: "pref_change", name: "theme" });
        yield* settle;
      })
    );
    expect(syncs()).toBe(8);
    const relayed = server.readMarked.map(({ event }) => event);
    expect(relayed).toEqual([
      ...events.map((event) => ({ ...event, relay_id: expect.any(String) })),
      stamped,
    ]);
    expect(
      new Set(relayed.slice(0, events.length).map(({ relay_id }) => relay_id))
        .size
    ).toBe(events.length);
  });

  test("draft changes from Slack refresh only the drafts snapshot", async () => {
    const { gateway, run, syncs, taskSyncs } = setup();
    await run(
      Effect.gen(function* () {
        yield* connected;
        yield* gateway.push({ type: "draft_create", draft: {} });
        yield* gateway.push({ type: "draft_update", draft: {} });
        yield* gateway.push({ type: "draft_delete", draft_id: "Dr1" });
        yield* settle;
      })
    );
    expect([syncs(), taskSyncs]).toEqual([0, ["drafts", "drafts", "drafts"]]);
  });
});
