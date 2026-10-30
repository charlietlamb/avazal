import { describe, expect, test } from "bun:test";
import { Effect, Layer, Option } from "effect";
import { SlackImport, SlackImportLive } from "./import";
import {
  type FakeChannel,
  makeFakeServer,
  makeFakeSlack,
  ts,
} from "./slack-fake";
import { SlackWebLive } from "./web-api";

const series = (from: number, count: number) =>
  Array.from({ length: count }, (_, i) => ts(from + i));

const workspace = (channels: readonly FakeChannel[]) => {
  const slack = makeFakeSlack({ channels });
  const server = makeFakeServer({ channels });
  const layer = SlackImportLive.pipe(
    Layer.provide(SlackWebLive.pipe(Layer.provide(slack.transport))),
    Layer.provide(server.layer)
  );
  const run = Effect.flatMap(SlackImport, (slackImport) => slackImport.run);
  return {
    slack,
    server,
    run: () => Effect.runPromise(Effect.provide(run, layer)),
    layer,
  };
};

const historyCalls = (slack: ReturnType<typeof makeFakeSlack>) =>
  slack.calls.filter((call) => call.method === "conversations.history");

describe("slack import", () => {
  test("imports every message of a large workspace, nothing missed, newest first", async () => {
    const channels: FakeChannel[] = Array.from({ length: 40 }, (_, i) => ({
      id: `C${i}`,
      messages: series(i * 10_000, 1050),
      ...(i === 7 ? { unread: true } : {}),
    }));
    channels.push({ id: "D1", direct: true, messages: series(500_000, 30) });
    const { slack, server, run } = workspace(channels);

    const [report] = Option.getOrThrow(await run());

    const missing = channels.flatMap((channel) =>
      channel.messages.filter(
        (message) => !server.stored(channel.id).has(message)
      )
    );
    const firstWarm = server.batches.findIndex(
      (batch) => batch.messages.length === 200
    );
    const hotBatches = server.batches.slice(0, firstWarm);
    expect({
      missing: missing.length,
      status: report?.status,
      hotPages: report?.hotPages,
      hotFirst: hotBatches.length === channels.length,
      hotNewest: hotBatches.every(
        (batch) =>
          (batch.messages[0] as { ts: string }).ts ===
          slack.channel(batch.conversationId)?.messages[0]
      ),
      priority: server.batches
        .slice(0, 2)
        .map((batch): string => batch.conversationId),
      failed: report?.failed,
    }).toEqual({
      missing: 0,
      status: "imported",
      hotPages: 41,
      hotFirst: true,
      hotNewest: true,
      priority: ["C7", "D1"],
      failed: 0,
    });
  });

  test("a second run with nothing new reads no history", async () => {
    const { slack, run } = workspace([
      { id: "C1", messages: series(0, 250) },
      { id: "C2", messages: series(1000, 10) },
    ]);
    await run();
    const before = historyCalls(slack).length;
    await run();
    expect(historyCalls(slack).length - before).toBe(0);
  });

  test("fills forward gaps for changed channels only", async () => {
    const { slack, server, run } = workspace([
      { id: "C1", messages: series(0, 50) },
      { id: "C2", messages: series(1000, 50) },
    ]);
    await run();
    const missed = series(2000, 450);
    for (const message of missed) {
      slack.post("C2", message);
    }
    const before = historyCalls(slack).length;

    await run();

    const touched = historyCalls(slack)
      .slice(before)
      .map((call) => call.params.channel);
    expect({
      touched: [...new Set(touched)],
      missing: missed.filter((message) => !server.stored("C2").has(message))
        .length,
    }).toEqual({ touched: ["C2"], missing: 0 });
  });

  test("resumes backfill from the server cursor", async () => {
    const { slack, server, run } = workspace([
      { id: "C1", messages: series(0, 700) },
    ]);
    await run();
    const fetched = historyCalls(slack).map((call) => call.params.latest);
    expect({
      stored: server.stored("C1").size,
      pages: fetched.length,
      cursors: fetched.filter((latest) => latest !== undefined).length,
    }).toEqual({ stored: 700, pages: 4, cursors: 3 });
  });

  test("retries rate-limited reads and skips channels the server does not know", async () => {
    const slack = makeFakeSlack({
      rateLimitFirst: 3,
      channels: [
        { id: "C1", messages: series(0, 20) },
        { id: "CNEW", messages: series(100, 5) },
      ],
    });
    const server = makeFakeServer({ channels: [{ id: "C1" }] });
    const layer = SlackImportLive.pipe(
      Layer.provide(SlackWebLive.pipe(Layer.provide(slack.transport))),
      Layer.provide(server.layer)
    );
    const [report] = Option.getOrThrow(
      await Effect.runPromise(
        Effect.provide(
          Effect.flatMap(SlackImport, (slackImport) => slackImport.run),
          layer
        )
      )
    );
    expect({
      stored: server.stored("C1").size,
      failed: report?.failed,
    }).toEqual({ stored: 20, failed: 0 });
  });

  test("skips a workspace signed in as a different Slack member", async () => {
    const slack = makeFakeSlack({
      memberId: "U2",
      channels: [{ id: "C1", messages: series(0, 5) }],
    });
    const server = makeFakeServer({ channels: [{ id: "C1" }] });
    const layer = SlackImportLive.pipe(
      Layer.provide(SlackWebLive.pipe(Layer.provide(slack.transport))),
      Layer.provide(server.layer)
    );
    const result = await Effect.runPromise(
      Effect.provide(
        Effect.flatMap(SlackImport, (slackImport) => slackImport.run),
        layer
      )
    );
    expect(Option.getOrThrow(result)[0]).toMatchObject({
      status: "skipped",
      reason: "account_mismatch",
    });
    expect(server.stored("C1").size).toBe(0);
  });

  test("runs once at a time", async () => {
    const { layer } = workspace([{ id: "C1", messages: series(0, 400) }]);
    const results = await Effect.runPromise(
      Effect.provide(
        Effect.flatMap(SlackImport, (slackImport) =>
          Effect.all([slackImport.run, slackImport.run], {
            concurrency: "unbounded",
          })
        ),
        layer
      )
    );
    expect(results.map(Option.isSome).sort()).toEqual([false, true]);
  });
});
