import { describe, expect, test } from "bun:test";
import type { SlackActionRequest } from "@avazal/schema/desktop/slack-actions";
import {
  Duration,
  Effect,
  Layer,
  Logger,
  LogLevel,
  TestClock,
  TestContext,
} from "effect";
import { SlackSnapshotSync } from "../import/sync/snapshot-sync";
import {
  type FakeSaved,
  makeFakeServer,
  makeFakeSlack,
  ts,
} from "../slack-fake";
import { slackPacerLayer } from "../transport/pacer";
import { SlackWebLive } from "../transport/web-api";
import { SlackActions, SlackActionsLive } from "./slack-actions";

const ROOT = ts(1);
const QUIET = ts(2);

const setup = (
  options: {
    readonly memberId?: string;
    readonly saved?: readonly FakeSaved[];
    readonly signedOut?: boolean;
  } = {}
) => {
  const slack = makeFakeSlack({
    saved: options.saved ?? [],
    channels: [
      {
        id: "C1",
        messages: [QUIET, ROOT],
        threads: { [ROOT]: [ts(3)], [QUIET]: [] },
      },
    ],
    signedOut: options.signedOut ?? false,
    ...(options.memberId === undefined ? {} : { memberId: options.memberId }),
  });
  const server = makeFakeServer({ channels: [] });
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
  const web = SlackWebLive.pipe(
    Layer.provide(slack.transport),
    Layer.provide(
      slackPacerLayer({ interval: Duration.zero, jitter: Duration.zero })
    )
  );
  const layer = SlackActionsLive.pipe(
    Layer.provide(web),
    Layer.provide(server.layer),
    Layer.provide(snapshots)
  );
  const run = (request: SlackActionRequest) =>
    Effect.runPromise(
      Effect.flatMap(SlackActions, (actions) =>
        Effect.fork(actions.run(request)).pipe(
          Effect.tap(() => TestClock.adjust(Duration.minutes(1))),
          Effect.flatMap((fiber) => fiber.await),
          Effect.flatten
        )
      ).pipe(
        Effect.provide(layer),
        Effect.provide(TestContext.TestContext),
        Logger.withMinimumLogLevel(LogLevel.Error)
      )
    );
  const writes = () =>
    slack.calls.filter(
      (call) =>
        call.method === "users.prefs.setNotifications" ||
        (call.method.startsWith("saved.") && call.method !== "saved.list") ||
        call.method.startsWith("subscriptions.thread.")
    );
  return { slack, run, writes, syncs: () => syncs, taskSyncs };
};

const mute = (muted: boolean): SlackActionRequest => ({
  _tag: "SetMuted",
  workspaceId: "chws_1",
  conversationId: "C1" as never,
  muted,
});

const follow = (rootId: string, following: boolean): SlackActionRequest => ({
  _tag: "SetFollowing",
  workspaceId: "chws_1",
  conversationId: "C1" as never,
  rootId: rootId as never,
  following,
});

const savedChange = (
  change: Extract<SlackActionRequest, { _tag: "SetSaved" }>["change"],
  messageId = ROOT
): SlackActionRequest => ({
  _tag: "SetSaved",
  workspaceId: "chws_1",
  conversationId: "C1" as never,
  messageId: messageId as never,
  change,
});

const savedOf = (slack: ReturnType<typeof setup>["slack"]) => {
  const item = slack.saved.get(`C1:${ROOT}`);
  return (
    item && {
      archived: item.archived,
      completed: item.completedAt > 0,
      due: item.due,
    }
  );
};

describe("SlackActions", () => {
  test("mutes and unmutes a channel, confirmed by Slack's answer, then refreshes snapshots", async () => {
    const { slack, run, syncs } = setup();
    expect(await run(mute(true))).toEqual({ _tag: "Done" });
    expect(slack.muted.has("C1")).toBe(true);
    expect(await run(mute(false))).toEqual({ _tag: "Done" });
    expect(slack.muted.has("C1")).toBe(false);
    expect(syncs()).toBe(2);
  });

  test("follows and unfollows a thread with replies, read back from the root", async () => {
    const { slack, run } = setup();
    expect(await run(follow(ROOT, true))).toEqual({ _tag: "Done" });
    expect(slack.subscribed.has(`C1:${ROOT}`)).toBe(true);
    expect(await run(follow(ROOT, false))).toEqual({ _tag: "Done" });
    expect(slack.subscribed.size).toBe(0);
  });

  test("a follow Slack silently drops on a reply-less message is not reported as done", async () => {
    const { run, syncs } = setup();
    expect(await run(follow(QUIET, true))).toEqual({
      _tag: "NotDone",
      reason: "Slack only follows threads that have replies",
    });
    expect(syncs()).toBe(0);
  });

  test("never writes without a session, as someone else, or for another workspace", async () => {
    const signedOut = setup({ signedOut: true });
    const someoneElse = setup({ memberId: "U0SOMEONE_ELSE" });
    const elsewhere = setup();
    expect([
      (await signedOut.run(mute(true)))._tag,
      await someoneElse.run(mute(true)),
      (await elsewhere.run({ ...mute(true), workspaceId: "chws_other" }))._tag,
    ]).toEqual([
      "NotDone",
      { _tag: "NotDone", reason: "signed in to Slack as someone else" },
      "NotDone",
    ]);
    expect([
      ...signedOut.writes(),
      ...someoneElse.writes(),
      ...elsewhere.writes(),
    ]).toEqual([]);
  });

  test("saves, moves through every state and removes, matching Slack's flags", async () => {
    const { slack, run, syncs } = setup();
    expect(await run(savedChange({ _tag: "Add" }))).toEqual({ _tag: "Done" });
    expect(await run(savedChange({ _tag: "Add" }))).toEqual({ _tag: "Done" });
    const trail: unknown[] = [savedOf(slack)];
    for (const state of [
      "completed",
      "archived",
      "completed",
      "in_progress",
      "archived",
      "in_progress",
    ] as const) {
      expect(await run(savedChange({ _tag: "Move", state }))).toEqual({
        _tag: "Done",
      });
      trail.push(savedOf(slack));
    }
    expect(trail).toEqual([
      { archived: false, completed: false, due: 0 },
      { archived: false, completed: true, due: 0 },
      { archived: true, completed: true, due: 1 },
      { archived: false, completed: true, due: 0 },
      { archived: false, completed: false, due: 0 },
      { archived: true, completed: false, due: 1 },
      { archived: false, completed: false, due: 0 },
    ]);
    expect(await run(savedChange({ _tag: "Remove" }))).toEqual({
      _tag: "Done",
    });
    expect(await run(savedChange({ _tag: "Remove" }))).toEqual({
      _tag: "Done",
    });
    expect(slack.saved.size).toBe(0);
    expect(syncs()).toBe(10);
  });

  test("sets and clears a reminder to the second", async () => {
    const { slack, run } = setup();
    await run(savedChange({ _tag: "Add" }));
    const at = new Date(1_900_000_000_500);
    expect(await run(savedChange({ _tag: "Remind", at }))).toEqual({
      _tag: "Done",
    });
    expect(savedOf(slack)?.due).toBe(1_900_000_000);
    expect(await run(savedChange({ _tag: "Remind", at: null }))).toEqual({
      _tag: "Done",
    });
    expect(savedOf(slack)?.due).toBe(0);
  });

  test("a change to an item Slack no longer has is not done", async () => {
    const { run, syncs } = setup();
    expect(
      await run(savedChange({ _tag: "Move", state: "completed" }))
    ).toEqual({ _tag: "NotDone", reason: "saved_not_found" });
    expect(await run(savedChange({ _tag: "Remind", at: null }))).toEqual({
      _tag: "NotDone",
      reason: "saved_not_found",
    });
    expect(syncs()).toBe(0);
  });

  test("never saves without a session or as someone else", async () => {
    const signedOut = setup({ signedOut: true });
    const someoneElse = setup({ memberId: "U0SOMEONE_ELSE" });
    expect([
      (await signedOut.run(savedChange({ _tag: "Add" })))._tag,
      (await someoneElse.run(savedChange({ _tag: "Add" })))._tag,
    ]).toEqual(["NotDone", "NotDone"]);
    expect([...signedOut.writes(), ...someoneElse.writes()]).toEqual([]);
  });
});
