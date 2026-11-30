import { describe, expect, test } from "bun:test";
import { RichText } from "@avazal/schema/chat/messages/rich-text";
import { messageBlocks } from "@avazal/slack/mapping/messages/post-params";
import {
  Duration,
  Effect,
  Layer,
  Logger,
  LogLevel,
  Schema,
  TestClock,
  TestContext,
} from "effect";
import { askBridge, type SlackRequestInput } from "../bridge/bridge-testing";
import { type SlackBridge, SlackBridgeLive } from "../bridge/slack-bridge";
import {
  SlackSnapshotSync,
  slackSnapshotSyncLayer,
} from "../import/sync/snapshot-sync";
import {
  type FakeDraft,
  makeFakeServer,
  makeFakeSlack,
  ts,
} from "../slack-fake";
import { slackPacerLayer } from "../transport/pacer";
import { SlackWebLive } from "../transport/web-api";
import { slackDraftsTask } from "./slack-drafts";

const ROOT = ts(1);
const encodeRichText = Schema.encodeSync(RichText);
const FIRST_TEXT = /"text":"([^"]*)"/;

const text = (value: string): RichText => ({
  blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text: value }] }],
});

const draft = (
  id: string,
  value: string,
  extra: Partial<FakeDraft> = {}
): FakeDraft => ({
  id,
  channel: "C1",
  blocks: messageBlocks(text(value)),
  deleted: false,
  updated: 1_700_000_000,
  ...extra,
});

const setup = (
  options: {
    readonly drafts?: readonly FakeDraft[];
    readonly memberId?: string;
    readonly signedOut?: boolean;
  } = {}
) => {
  const slack = makeFakeSlack({
    channels: [{ id: "C1", messages: [ROOT] }],
    drafts: options.drafts ?? [],
    signedOut: options.signedOut ?? false,
    ...(options.memberId === undefined ? {} : { memberId: options.memberId }),
  });
  const server = makeFakeServer({ channels: [] });
  const web = SlackWebLive.pipe(
    Layer.provide(slack.transport),
    Layer.provide(
      slackPacerLayer({ interval: Duration.zero, jitter: Duration.zero })
    )
  );
  const snapshots = slackSnapshotSyncLayer([slackDraftsTask]).pipe(
    Layer.provide(web),
    Layer.provide([server.layer, server.imports])
  );
  const layer = Layer.mergeAll(
    snapshots,
    SlackBridgeLive.pipe(
      Layer.provide(web),
      Layer.provide(server.layer),
      Layer.provide(snapshots)
    )
  );
  const run = <A, E>(
    program: Effect.Effect<A, E, SlackBridge | SlackSnapshotSync>
  ) =>
    Effect.runPromise(
      Effect.fork(program).pipe(
        Effect.tap(() => TestClock.adjust(Duration.minutes(1))),
        Effect.flatMap((fiber) => fiber.await),
        Effect.flatten,
        Effect.provide(layer),
        Effect.provide(TestContext.TestContext),
        Logger.withMinimumLogLevel(LogLevel.Error)
      )
    );
  const sync = () => run(Effect.flatMap(SlackSnapshotSync, (s) => s.syncNow));
  const write = (
    threadRootId: string | null,
    content: RichText | null,
    workspaceId = "chws_1",
    conversationId = "C1"
  ) =>
    run(
      askBridge({
        _tag: "SetDraft",
        workspaceId,
        conversationId,
        threadRootId,
        content: content === null ? null : encodeRichText(content),
      } satisfies SlackRequestInput)
    );
  const live = () =>
    [...slack.drafts.values()]
      .filter((entry) => !entry.deleted)
      .map((entry) => ({
        thread: entry.thread ?? null,
        text: JSON.stringify(entry.blocks).match(FIRST_TEXT)?.[1],
        files: entry.files ?? [],
      }));
  const writes = () =>
    slack.calls
      .filter(
        (call) =>
          call.method.startsWith("drafts.") && call.method !== "drafts.list"
      )
      .map((call) => call.method);
  return { slack, server, sync, write, live, writes };
};

const plainOf = (content: RichText) =>
  content.blocks
    .flatMap((block) => ("inlines" in block ? block.inlines : []))
    .map((inline) => ("text" in inline ? inline.text : ""))
    .join("");

describe("slack drafts snapshot", () => {
  test("reads channel and thread drafts and drops deleted, scheduled and file-only ones", async () => {
    const { server, sync } = setup({
      drafts: [
        draft("Dr1", "channel draft"),
        draft("Dr2", "thread draft", { thread: ROOT, updated: 1_700_000_500 }),
        draft("Dr3", "gone", { deleted: true, channel: "C2" }),
        draft("Dr4", "later", { scheduled: 1_900_000_000, channel: "C3" }),
        draft("Dr5", "", { blocks: [], channel: "C4" }),
      ],
    });
    const outcomes = await sync();
    expect(outcomes.map((outcome) => outcome.status)).toEqual(["synced"]);
    const [snapshot] = server.draftSnapshots;
    expect(String(snapshot?.memberId)).toBe("U1");
    expect(snapshot?.readAt).toBeInstanceOf(Date);
    expect(
      snapshot?.drafts.map((item) => [
        String(item.conversationId),
        item.threadRootId === null ? null : String(item.threadRootId),
        plainOf(item.content),
        item.updatedAt.getTime(),
      ])
    ).toEqual([
      ["C1", null, "channel draft", 1_700_000_000_000],
      ["C1", ROOT, "thread draft", 1_700_000_500_000],
    ]);
  });

  test("pushes an empty snapshot so drafts cleared in Slack leave Avazal", async () => {
    const { server, sync } = setup({
      drafts: [draft("Dr1", "x", { deleted: true })],
    });
    await sync();
    expect(server.draftSnapshots.map((s) => s.drafts.length)).toEqual([0]);
  });

  test("never pushes when Slack is signed in as someone else", async () => {
    const { server, sync } = setup({
      memberId: "U0SOMEONE_ELSE",
      drafts: [draft("Dr1", "x")],
    });
    expect((await sync()).map((outcome) => outcome.status)).toEqual([
      "skipped",
    ]);
    expect(server.draftSnapshots).toEqual([]);
  });
});

describe("slack draft writes", () => {
  test("creates, updates and deletes the channel draft without resyncing", async () => {
    const { server, write, live, writes } = setup();
    expect(await write(null, text("one"))).toEqual({ _tag: "Done" });
    expect(await write(null, text("two"))).toEqual({ _tag: "Done" });
    expect(live()).toEqual([{ thread: null, text: "two", files: [] }]);
    expect(await write(null, null)).toEqual({ _tag: "Done" });
    expect(await write(null, null)).toEqual({ _tag: "Done" });
    expect(live()).toEqual([]);
    expect(writes()).toEqual([
      "drafts.create",
      "drafts.update",
      "drafts.delete",
    ]);
    expect(server.draftSnapshots).toEqual([]);
  });

  test("keeps a thread draft apart from the channel draft", async () => {
    const { write, live } = setup({ drafts: [draft("Dr1", "channel")] });
    await write(ROOT, text("reply"));
    expect(live()).toEqual([
      { thread: null, text: "channel", files: [] },
      { thread: ROOT, text: "reply", files: [] },
    ]);
  });

  test("a blank draft deletes, and updating keeps files attached in Slack", async () => {
    const { write, live } = setup({
      drafts: [draft("Dr1", "with file", { files: ["F1"] })],
    });
    await write(null, text("edited"));
    expect(live()).toEqual([{ thread: null, text: "edited", files: ["F1"] }]);
    await write(null, { blocks: [] });
    expect(live()).toEqual([]);
  });

  test("an edit made in another Slack client between list and write is retried once", async () => {
    const { slack, write, live } = setup({ drafts: [draft("Dr1", "start")] });
    let raced = false;
    const post = slack.calls.push.bind(slack.calls);
    slack.calls.push = (...calls) => {
      if (!raced && calls[0]?.method === "drafts.update") {
        raced = true;
        slack.editDraftElsewhere("Dr1", messageBlocks(text("elsewhere")));
      }
      return post(...calls);
    };
    expect(await write(null, text("mine"))).toEqual({ _tag: "Done" });
    expect(live()).toEqual([{ thread: null, text: "mine", files: [] }]);
  });

  test("never writes without a session, as someone else, or for another workspace", async () => {
    const signedOut = setup({ signedOut: true });
    const someoneElse = setup({ memberId: "U0SOMEONE_ELSE" });
    const elsewhere = setup();
    expect([
      (await signedOut.write(null, text("x")))._tag,
      (await someoneElse.write(null, text("x")))._tag,
      (await elsewhere.write(null, text("x"), "chws_other"))._tag,
    ]).toEqual(["NotDone", "NotDone", "NotDone"]);
    expect([
      ...signedOut.writes(),
      ...someoneElse.writes(),
      ...elsewhere.writes(),
    ]).toEqual([]);
  });

  test("a channel Slack doesn't know is not done", async () => {
    const { write, live } = setup();
    expect(await write(null, text("x"), "chws_1", "C9")).toEqual({
      _tag: "NotDone",
      reason: "invalid_channel",
      method: "drafts.create",
    });
    expect(live()).toEqual([]);
  });
});
