import { describe, expect, test } from "bun:test";
import { ChatWorkspaceWireId } from "@avazal/schema/chat/ids";
import { Duration, Effect, Layer, Logger, LogLevel, Stream } from "effect";
import {
  type FakeChannel,
  makeFakeServer,
  makeFakeSlack,
  ts,
} from "../slack-fake";
import { slackPacerLayer } from "../transport/pacer";
import { SlackWebLive } from "../transport/web-api";
import { type ImportFocus, SlackImport, SlackImportLive } from "./import";

const series = (from: number, count: number) =>
  Array.from({ length: count }, (_, i) => ts(from + i));

type Slack = ReturnType<typeof makeFakeSlack>;
type Server = ReturnType<typeof makeFakeServer>;
type ImportService = typeof SlackImport.Service;

const runWith = <A>(
  slack: Slack,
  server: Server,
  use: (slackImport: ImportService) => Effect.Effect<A>
) =>
  Effect.runPromise(
    Effect.flatMap(SlackImport, use).pipe(
      Effect.provide(
        SlackImportLive.pipe(
          Layer.provide(
            SlackWebLive.pipe(
              Layer.provide(slack.transport),
              Layer.provide(
                slackPacerLayer({
                  interval: Duration.zero,
                  jitter: Duration.zero,
                })
              )
            )
          ),
          Layer.provide(server.layer)
        )
      ),
      Logger.withMinimumLogLevel(LogLevel.Error)
    )
  );

const workspace = (
  channels: readonly FakeChannel[],
  options: {
    readonly claimed?: readonly string[];
    readonly partial?: Record<string, readonly string[]>;
  } = {}
) => {
  const slack = makeFakeSlack({ channels });
  const server = makeFakeServer({ channels, ...options });
  return {
    slack,
    server,
    run: <A>(use: (slackImport: ImportService) => Effect.Effect<A>) =>
      runWith(slack, server, use),
  };
};

const fullImport = (slackImport: ImportService) =>
  Effect.zipRight(slackImport.refresh(true), slackImport.idle);

const historyCalls = (slack: Slack) =>
  slack.calls.filter((call) => call.method === "conversations.history");

const missingFrom = (server: Server, channels: readonly FakeChannel[]) =>
  channels.flatMap((channel) =>
    channel.messages.filter(
      (message) => !server.stored(channel.id).has(message)
    )
  ).length;

const history = (conversationId: string): ImportFocus => ({
  _tag: "History",
  workspaceId: ChatWorkspaceWireId.make("chws_1"),
  conversationId,
});

describe("slack import", () => {
  test("imports a large workspace, newest of every channel first, nothing missed", async () => {
    const channels: FakeChannel[] = Array.from({ length: 40 }, (_, i) => ({
      id: `C${i}`,
      messages: series(i * 10_000, 1050),
      ...(i === 7 ? { unread: true } : {}),
    }));
    channels.push({ id: "D1", direct: true, messages: series(500_000, 30) });
    const { slack, server, run } = workspace(channels);

    await run(fullImport);

    const calls = historyCalls(slack);
    const newest = calls.filter((call) => call.params.latest === undefined);
    const lastNewest = calls.lastIndexOf(newest.at(-1) ?? calls[0]);
    expect({
      missing: missingFrom(server, channels),
      newestPages: newest.length,
      newestFirst: lastNewest < newest.length + 5,
      priority: newest.slice(0, 2).map((call) => call.params.channel),
    }).toEqual({
      missing: 0,
      newestPages: 41,
      newestFirst: true,
      priority: ["C7", "D1"],
    });
  });

  test("a second refresh with nothing new reads no history", async () => {
    const { slack, run } = workspace([
      { id: "C1", messages: series(0, 250) },
      { id: "C2", messages: series(1000, 10) },
    ]);
    const before = await run((slackImport) =>
      Effect.gen(function* () {
        yield* fullImport(slackImport);
        const reads = historyCalls(slack).length;
        yield* fullImport(slackImport);
        return reads;
      })
    );
    expect(historyCalls(slack).length - before).toBe(0);
  });

  test("fills forward gaps for changed channels only", async () => {
    const channels = [
      { id: "C1", messages: series(0, 50) },
      { id: "C2", messages: series(1000, 50) },
    ];
    const { slack, server, run } = workspace(channels);
    const missed = series(2000, 450);
    const before = await run((slackImport) =>
      Effect.gen(function* () {
        yield* fullImport(slackImport);
        for (const message of missed) {
          slack.post("C2", message);
        }
        const reads = historyCalls(slack).length;
        yield* fullImport(slackImport);
        return reads;
      })
    );
    const touched = historyCalls(slack)
      .slice(before)
      .map((call) => call.params.channel);
    expect({
      touched: [...new Set(touched)],
      missing: missed.filter((message) => !server.stored("C2").has(message))
        .length,
    }).toEqual({ touched: ["C2"], missing: 0 });
  });

  test("resumes older history from the server cursor", async () => {
    const all = series(0, 700);
    const { slack, server, run } = workspace([{ id: "C1", messages: all }], {
      partial: { C1: all.slice(-100) },
    });
    await run(fullImport);
    const calls = historyCalls(slack);
    expect({
      stored: server.stored("C1").size,
      newestReads: calls.filter((call) => call.params.latest === undefined)
        .length,
      firstCursor: calls[0]?.params.latest,
    }).toEqual({
      stored: 700,
      newestReads: 0,
      firstCursor: all.at(-100) ?? "",
    });
  });

  test("scrolling up jumps the queue ahead of background history", async () => {
    const channels: FakeChannel[] = Array.from({ length: 30 }, (_, i) => ({
      id: `C${i}`,
      messages: series(i * 10_000, 3000),
    }));
    const { slack, server, run } = workspace(channels);
    const readsAtFocus = await run((slackImport) =>
      Effect.gen(function* () {
        yield* slackImport.refresh(true);
        yield* slackImport.focus(history("C29"));
        yield* slackImport.focus(history("C29"));
        const reads = historyCalls(slack).length;
        yield* slackImport.idle;
        return reads;
      })
    );
    expect({
      quick: readsAtFocus < 45,
      focused: server.stored("C29").size >= 500,
      missing: missingFrom(server, channels),
    }).toEqual({ quick: true, focused: true, missing: 0 });
  });

  test("skips channels a teammate is importing until the user scrolls up in one", async () => {
    const channels = [
      { id: "C1", messages: series(0, 500) },
      { id: "C2", messages: series(1000, 20) },
    ];
    const { slack, server, run } = workspace(channels, { claimed: ["C1"] });
    const readsBeforeFocus = await run((slackImport) =>
      Effect.gen(function* () {
        yield* fullImport(slackImport);
        const reads = historyCalls(slack).map((call) => call.params.channel);
        yield* slackImport.focus(history("C1"));
        return reads;
      })
    );
    expect({
      skipped: readsBeforeFocus.includes("C1"),
      others: server.stored("C2").size,
      takeOver: server.batches.find((batch) => batch.conversationId === "C1")
        ?.backfill?.takeOver,
    }).toEqual({ skipped: false, others: 20, takeOver: true });
  });

  test("taking over a claimed channel keeps importing it to the end", async () => {
    const channels = [{ id: "C1", messages: series(0, 700) }];
    const { server, run } = workspace(channels, { claimed: ["C1"] });
    await run((slackImport) =>
      Effect.gen(function* () {
        yield* fullImport(slackImport);
        yield* slackImport.focus(history("C1"));
        yield* slackImport.idle;
      })
    );
    expect(missingFrom(server, channels)).toBe(0);
  });

  test("opening a thread imports all of its replies", async () => {
    const root = ts(10);
    const replies = series(100, 450);
    const { server, run } = workspace([
      { id: "C1", messages: series(0, 20), threads: { [root]: replies } },
    ]);
    await run((slackImport) =>
      Effect.gen(function* () {
        yield* fullImport(slackImport);
        yield* slackImport.focus({
          _tag: "Thread",
          workspaceId: ChatWorkspaceWireId.make("chws_1"),
          conversationId: "C1",
          rootId: root,
        });
      })
    );
    expect(
      replies.filter((reply) => !server.stored("C1").has(reply)).length
    ).toBe(0);
  });

  test("pages through a long thread across capped continuation tasks", async () => {
    const root = ts(10);
    const replies = series(100, 10_500);
    const { server, run } = workspace([
      { id: "C1", messages: series(0, 20), threads: { [root]: replies } },
    ]);
    await run((slackImport) =>
      Effect.gen(function* () {
        yield* fullImport(slackImport);
        yield* slackImport.focus({
          _tag: "Thread",
          workspaceId: ChatWorkspaceWireId.make("chws_1"),
          conversationId: "C1",
          rootId: root,
        });
        yield* slackImport.idle;
      })
    );
    expect(
      replies.filter((reply) => !server.stored("C1").has(reply)).length
    ).toBe(0);
  });

  test("fills a forward gap larger than one task's page cap", async () => {
    const channels = [{ id: "C1", messages: series(0, 50) }];
    const { slack, server, run } = workspace(channels);
    const missed = series(1000, 10_500);
    await run((slackImport) =>
      Effect.gen(function* () {
        yield* fullImport(slackImport);
        for (const message of missed) {
          slack.post("C1", message);
        }
        yield* fullImport(slackImport);
      })
    );
    expect(
      missed.filter((message) => !server.stored("C1").has(message)).length
    ).toBe(0);
  });

  test("retries rate-limited reads and ignores channels the server does not know", async () => {
    const slack = makeFakeSlack({
      rateLimitFirst: 3,
      channels: [
        { id: "C1", messages: series(0, 20) },
        { id: "CNEW", messages: series(100, 5) },
      ],
    });
    const server = makeFakeServer({ channels: [{ id: "C1" }] });
    await runWith(slack, server, fullImport);
    expect(server.stored("C1").size).toBe(20);
  });

  const statusAfter = (slack: Slack, server: Server) =>
    runWith(slack, server, (slackImport) =>
      Effect.gen(function* () {
        yield* fullImport(slackImport);
        return yield* slackImport.statuses.pipe(Stream.take(1), Stream.runHead);
      })
    );

  test("reports a workspace signed in as a different Slack member", async () => {
    const slack = makeFakeSlack({
      memberId: "U2",
      channels: [{ id: "C1", messages: series(0, 5) }],
    });
    const server = makeFakeServer({ channels: [{ id: "C1" }] });
    const statuses = await statusAfter(slack, server);
    expect({
      status: statuses.pipe((value) =>
        value._tag === "Some" ? value.value.get("chws_1") : null
      ),
      stored: server.stored("C1").size,
    }).toEqual({ status: "account_mismatch", stored: 0 });
  });

  test("reports a signed-out Slack session", async () => {
    const slack = makeFakeSlack({
      signedOut: true,
      channels: [{ id: "C1", messages: series(0, 5) }],
    });
    const server = makeFakeServer({ channels: [{ id: "C1" }] });
    const statuses = await statusAfter(slack, server);
    expect(statuses._tag === "Some" ? statuses.value.get("chws_1") : null).toBe(
      "signed_out"
    );
  });
});
