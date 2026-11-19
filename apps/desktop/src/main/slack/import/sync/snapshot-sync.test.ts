import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { FollowedThreadKey } from "@avazal/schema/chat/sidebar/followed-threads";
import {
  Deferred,
  Duration,
  Effect,
  Fiber,
  HashMap,
  Layer,
  Logger,
  LogLevel,
  Option,
  TestClock,
  TestContext,
} from "effect";
import { makeFakeServer, makeFakeSlack } from "../../slack-fake";
import { slackPacerLayer } from "../../transport/pacer";
import { SlackCallFailed } from "../../transport/slack-errors";
import { SlackWebLive } from "../../transport/web-api";
import { followedThreadsTask } from "../../views/slack-followed-threads";
import {
  SlackSnapshotSync,
  type SnapshotTask,
  slackSnapshotSyncLayer,
  snapshotTask,
} from "./snapshot-sync";

const followed = [{ channel: "C1", root: "1.1" }];

const setup = (
  options: {
    readonly behind?: readonly FollowedThreadKey[];
    readonly enterpriseId?: string;
    readonly serverMember?: string;
    readonly serverTeam?: string;
    readonly slackTeam?: string;
    readonly signedOut?: boolean;
    readonly tasks?: readonly SnapshotTask[];
  } = {}
) => {
  const slack = makeFakeSlack({
    channels: [],
    followed,
    signedOut: options.signedOut ?? false,
    ...(options.slackTeam === undefined ? {} : { teamId: options.slackTeam }),
    ...(options.enterpriseId === undefined
      ? {}
      : { enterpriseId: options.enterpriseId }),
  });
  const server = makeFakeServer({
    channels: [],
    memberId: options.serverMember ?? "U1",
    ...(options.serverTeam === undefined ? {} : { teamId: options.serverTeam }),
    ...(options.behind === undefined ? {} : { behind: options.behind }),
  });
  const web = SlackWebLive.pipe(
    Layer.provide(slack.transport),
    Layer.provide(
      slackPacerLayer({ interval: Duration.zero, jitter: Duration.zero })
    )
  );
  const layer = slackSnapshotSyncLayer(
    options.tasks ?? [followedThreadsTask]
  ).pipe(Layer.provide(web), Layer.provide([server.layer, server.imports]));
  const run = <A, E>(program: Effect.Effect<A, E, SlackSnapshotSync>) =>
    Effect.runPromise(
      program.pipe(
        Effect.provide(layer),
        Effect.provide(TestContext.TestContext),
        Logger.withMinimumLogLevel(LogLevel.Error)
      )
    );
  const warnings: { message: string; task: unknown }[] = [];
  const capture = Logger.make(({ logLevel, message, annotations }) => {
    if (logLevel === LogLevel.Warning) {
      warnings.push({
        message: [message].flat().join(" "),
        task: Option.getOrNull(HashMap.get(annotations, "task")),
      });
    }
  });
  const runLogged = <A, E>(program: Effect.Effect<A, E, SlackSnapshotSync>) =>
    Effect.runPromise(
      program.pipe(
        Effect.provide(layer),
        Effect.provide(TestContext.TestContext),
        Effect.provide(Logger.replace(Logger.defaultLogger, capture))
      )
    );
  return { slack, server, run, runLogged, warnings };
};

const syncNow = Effect.flatMap(SlackSnapshotSync, (sync) => sync.syncNow);

describe("slack snapshot sync", () => {
  test("pushes the followed-threads snapshot for a matching account", async () => {
    const { server, run } = setup();
    const outcomes = await run(syncNow);
    expect(outcomes).toEqual([
      { teamId: "T1", task: "followedThreads", status: "synced" },
    ]);
    expect(server.threadSnapshots).toEqual([
      {
        memberId: "U1",
        threads: [{ conversationId: "C1", rootId: "1.1", lastReadId: null }],
      },
    ]);
  });

  test("imports the replies of followed threads the server is missing", async () => {
    const behind = [
      { conversationId: ExternalId.make("C1"), rootId: ExternalId.make("1.1") },
    ];
    const { server, run } = setup({ behind });
    await run(syncNow);
    expect(server.threadImports).toEqual([behind]);
  });

  test("skips a signed-out session and a different Slack account", async () => {
    const signedOut = setup({ signedOut: true });
    expect(await signedOut.run(syncNow)).toEqual([
      {
        teamId: "T1",
        task: "followedThreads",
        status: "skipped",
        reason: "signed_out",
      },
    ]);
    const mismatch = setup({ serverMember: "U9" });
    expect(await mismatch.run(syncNow)).toEqual([
      {
        teamId: "T1",
        task: "followedThreads",
        status: "skipped",
        reason: "account_mismatch",
      },
    ]);
    expect(signedOut.server.threadSnapshots).toHaveLength(0);
    expect(mismatch.server.threadSnapshots).toHaveLength(0);
  });

  test("an Enterprise Grid session matches a connection stored under the org id", async () => {
    const grid = setup({
      slackTeam: "T1",
      enterpriseId: "E1",
      serverTeam: "E1",
    });
    const elsewhere = setup({
      slackTeam: "T1",
      enterpriseId: "E2",
      serverTeam: "E1",
    });
    expect([
      (await grid.run(syncNow)).map((outcome) => outcome.status),
      (await elsewhere.run(syncNow)).map((outcome) =>
        outcome.status === "skipped" ? outcome.reason : outcome.status
      ),
    ]).toEqual([["synced"], ["account_mismatch"]]);
  });

  test("a failing task does not block the others", async () => {
    const broken = snapshotTask({
      name: "broken",
      every: Duration.minutes(5),
      read: () =>
        Effect.fail(
          new SlackCallFailed({
            method: "x",
            error: "decode",
            transient: false,
          })
        ),
      push: () => Effect.void,
    });
    const { server, run } = setup({ tasks: [broken, followedThreadsTask] });
    const outcomes = await run(syncNow);
    expect(outcomes.map((outcome) => [outcome.task, outcome.status])).toEqual([
      ["broken", "skipped"],
      ["followedThreads", "synced"],
    ]);
    expect(server.threadSnapshots).toHaveLength(1);
  });

  test("a skipped task is logged with its reason", async () => {
    const { runLogged, warnings } = setup({ signedOut: true });
    await runLogged(syncNow);
    expect(warnings).toEqual([
      { message: "slack snapshot skipped", task: "followedThreads" },
    ]);
  });

  test("syncs that queue behind a run share one follow-up run", async () => {
    const { server, run } = setup();
    await run(
      Effect.all([syncNow, syncNow, syncNow, syncNow], {
        concurrency: "unbounded",
      })
    );
    expect(server.threadSnapshots.length).toBeLessThanOrEqual(2);
  });

  test("a sync asked for mid-read reads again once that read ends", async () => {
    const reads: number[] = [];
    let version = 0;
    const reading = Effect.runSync(Deferred.make<void>());
    const gate = Effect.runSync(Deferred.make<void>());
    const task = snapshotTask({
      name: "drafts",
      every: Duration.hours(1),
      read: () =>
        Effect.gen(function* () {
          const seen = version;
          if (reads.length === 0) {
            yield* Deferred.succeed(reading, undefined);
            yield* Deferred.await(gate);
          }
          reads.push(seen);
          return seen;
        }),
      push: () => Effect.void,
    });
    const { run } = setup({ tasks: [task] });
    await run(
      Effect.gen(function* () {
        const sync = yield* SlackSnapshotSync;
        const first = yield* Effect.fork(sync.sync("drafts"));
        yield* Deferred.await(reading);
        version = 1;
        const second = yield* Effect.fork(sync.sync("drafts"));
        yield* Deferred.succeed(gate, undefined);
        yield* Fiber.join(first);
        yield* Fiber.join(second);
      })
    );
    expect(reads).toEqual([0, 1]);
  });

  test("each task repeats on its own schedule", async () => {
    const { server, run } = setup();
    await run(
      Effect.gen(function* () {
        yield* SlackSnapshotSync;
        yield* TestClock.adjust(Duration.minutes(14));
        const before = server.threadSnapshots.length;
        yield* TestClock.adjust(Duration.minutes(1));
        yield* Effect.yieldNow();
        return before;
      }).pipe(Effect.tap((before) => Effect.sync(() => expect(before).toBe(0))))
    );
    expect(server.threadSnapshots).toHaveLength(1);
  });
});
