import { describe, expect, test } from "bun:test";
import { Duration, Effect, Layer, Logger, LogLevel } from "effect";
import {
  SlackSnapshotSync,
  slackSnapshotSyncLayer,
} from "../import/sync/snapshot-sync";
import {
  type FakeSaved,
  makeFakeServer,
  makeFakeSlack,
  ts,
} from "../slack-fake";
import { slackPacerLayer } from "../transport/pacer";
import { SlackWebLive } from "../transport/web-api";
import { slackSavedTask } from "./slack-saved";

const saved = (n: number, extra: Partial<FakeSaved> = {}): FakeSaved => ({
  channel: "C1",
  ts: ts(n),
  archived: false,
  completedAt: 0,
  createdAt: 1_800_000_000 + n,
  due: 0,
  ...extra,
});

const run = (items: readonly FakeSaved[], memberId?: string) => {
  const slack = makeFakeSlack({
    channels: [{ id: "C1", messages: [] }],
    saved: items,
  });
  const server = makeFakeServer({
    channels: [],
    ...(memberId === undefined ? {} : { memberId }),
  });
  const layer = slackSnapshotSyncLayer([slackSavedTask]).pipe(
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
  ).then((outcomes) => ({
    outcomes,
    pushed: server.savedSnapshots,
    lists: slack.calls.filter((call) => call.method === "saved.list"),
  }));
};

describe("slack saved items", () => {
  test("reads every filter, maps states and keeps only real due dates", async () => {
    const { outcomes, pushed } = await run([
      saved(1, { due: 1_900_000_000 }),
      saved(2, { completedAt: 1_800_000_050 }),
      saved(3, { archived: true, due: 1 }),
      saved(4, { archived: true, completedAt: 1_800_000_050, due: 1 }),
    ]);
    expect(outcomes.map((outcome) => outcome.status)).toEqual(["synced"]);
    const items = pushed[0]?.items ?? [];
    expect(
      items
        .map((item) => [
          String(item.messageId),
          item.state,
          item.remindAt?.getTime() ?? null,
        ])
        .sort()
    ).toEqual([
      [ts(1), "in_progress", 1_900_000_000_000],
      [ts(2), "completed", null],
      [ts(3), "archived", null],
      [ts(4), "archived", null],
    ]);
    expect(items[0]?.savedAt).toBeInstanceOf(Date);
  });

  test("pages through more than one page per filter", async () => {
    const many = Array.from({ length: 120 }, (_, index) => saved(index + 10));
    const { pushed, lists } = await run(many);
    expect(pushed[0]?.items.length).toBe(120);
    expect(lists.filter((call) => call.params.filter === "saved").length).toBe(
      3
    );
  });

  test("drops reminders and other non-message items", async () => {
    const { pushed } = await run([saved(1), saved(2, { type: "reminder" })]);
    expect(pushed[0]?.items.map((item) => String(item.messageId))).toEqual([
      ts(1),
    ]);
  });

  test("pushes an empty snapshot so removals in Slack reach Avazal", async () => {
    const { pushed } = await run([]);
    expect(
      pushed.map(({ memberId, items }) => [String(memberId), items.length])
    ).toEqual([["U1", 0]]);
  });

  test("never pushes when Slack is signed in as someone else", async () => {
    const { outcomes, pushed } = await run([saved(1)], "U0OTHER");
    expect(outcomes[0]?.status).toBe("skipped");
    expect(pushed).toEqual([]);
  });
});
