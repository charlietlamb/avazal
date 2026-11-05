import { describe, expect, test } from "bun:test";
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

const setup = (options: { readonly signedOut?: boolean } = {}) => {
  const slack = makeFakeSlack({
    channels: [],
    signedOut: options.signedOut ?? false,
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
  const layer = SlackLiveLayer.pipe(
    Layer.provide(snapshots),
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
  return { slack, server, gateway, run, syncs: () => syncs, taskSyncs };
};

const settle = TestClock.adjust(Duration.millis(10));

const connected = Effect.flatMap(SlackLive, (live) =>
  Effect.zipRight(live.connect, settle)
);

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
          workspaceId: "chws_1",
          conversationId: "C1",
          threadRootId: thread,
        });
        yield* typing;
        yield* typing;
        yield* TestClock.adjust(Duration.seconds(3));
        yield* typing;
        yield* live.typing({
          workspaceId: "chws_9",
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

  test("mute and follow changes from Slack refresh the snapshots", async () => {
    const { gateway, run, syncs } = setup();
    await run(
      Effect.gen(function* () {
        yield* connected;
        yield* gateway.push({
          type: "pref_change",
          name: "all_notifications_prefs",
          value: "{}",
        });
        yield* gateway.push({ type: "thread_subscribed", subscription: {} });
        yield* gateway.push({ type: "thread_unsubscribed", subscription: {} });
        yield* gateway.push({ type: "saved_added", saved: {}, counts: {} });
        yield* gateway.push({ type: "saved_deleted", saved: {}, counts: {} });
        yield* gateway.push({ type: "pref_change", name: "theme" });
        yield* settle;
      })
    );
    expect(syncs()).toBe(5);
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
