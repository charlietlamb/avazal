import { expect, test } from "bun:test";
import { Rejected } from "@avazal/chat/domain/errors";
import type { ChatSession } from "@avazal/chat/ports/chat-provider";
import type { TaskThread } from "@avazal/chat/ports/chat-provider-types";
import { ChatSurfaceReads } from "@avazal/chat/repositories/surfaces/surfaces";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import {
  Deferred,
  Effect,
  Exit,
  Fiber,
  Layer,
  TestClock,
  TestContext,
} from "effect";
import {
  rememberFresh,
  TaskCommentsLive,
  TaskCommentsService,
} from "../src/services/tasks/task-comments";
import {
  type ConversationWriter,
  WriteContext,
  WriteNotFound,
} from "../src/services/writes/write-context";

const CHANNEL = ConversationId.make("chcv_team");
const FILE = ExternalId.make("F0LIST");
const ITEM = ExternalId.make("Rec1");
const SESSION = { organizationId: "org", userId: "alice" };
const THREAD: TaskThread = {
  conversationId: ExternalId.make("C0LIST"),
  rootId: ExternalId.make("1700000000.000001"),
  changes: [],
  nextCursor: null,
};
type Fetch = (
  fileId: ExternalId,
  itemId: ExternalId,
  cursor?: string
) => Effect.Effect<TaskThread, Rejected>;

const live = (
  fetch: Fetch,
  authorize: () => Effect.Effect<void, Rejected> = () => Effect.void
) => {
  const writer = (accountId: string, organizationId: string) =>
    ({
      capabilities: { lists: true },
      viewer: { accountId, workspace: { id: accountId } },
      workspaceId: `chws_${organizationId}_${accountId}`,
      run: <A>(use: (chat: ChatSession) => Effect.Effect<A, Rejected>) =>
        Effect.zipRight(
          authorize(),
          use({ taskComments: fetch } as ChatSession)
        ),
    }) as unknown as ConversationWriter;
  return TaskCommentsLive.pipe(
    Layer.provide(
      Layer.mergeAll(
        Layer.succeed(WriteContext, {
          forViewer: () => Effect.dieMessage("unused"),
          inWorkspace: () => Effect.dieMessage("unused"),
          inConversation: (session, conversationId) =>
            conversationId === CHANNEL
              ? Effect.succeed(writer(session.userId, session.organizationId))
              : Effect.fail(new WriteNotFound()),
        }),
        Layer.succeed(ChatSurfaceReads, {
          canvases: () => Effect.dieMessage("unused"),
          files: () => Effect.dieMessage("unused"),
          fileTitles: () => Effect.dieMessage("unused"),
          huddles: () => Effect.dieMessage("unused"),
          members: () => Effect.succeed([]),
          pinned: () => Effect.dieMessage("unused"),
          sent: () => Effect.dieMessage("unused"),
          todos: () => Effect.dieMessage("unused"),
        })
      )
    )
  );
};
const read = (
  service: typeof TaskCommentsService.Service,
  item = ITEM,
  userId = "alice",
  cursor?: string
) => service.comments({ ...SESSION, userId }, CHANNEL, FILE, item, cursor);

test("concurrent cold opens share one Slack request instead of exhausting its minute budget", async () => {
  let calls = 0;
  await Effect.runPromise(
    Effect.gen(function* () {
      const service = yield* TaskCommentsService;
      const answers = yield* Effect.all([read(service), read(service)], {
        concurrency: "unbounded",
      });
      expect(answers).toHaveLength(2);
      expect(calls).toBe(1);
    }).pipe(
      Effect.provide(
        live(() =>
          Effect.gen(function* () {
            calls += 1;
            if (calls > 1) {
              return yield* new Rejected({
                reason: "Slack is busy. Try again in 60s",
              });
            }
            yield* Effect.sleep("20 millis");
            return THREAD;
          })
        )
      )
    )
  );
});

test("a failed cold read is not cached and an explicit retry can succeed", async () => {
  let calls = 0;
  await Effect.runPromise(
    Effect.gen(function* () {
      const service = yield* TaskCommentsService;
      expect(Exit.isFailure(yield* Effect.exit(read(service)))).toBe(true);
      expect((yield* read(service)).messages).toEqual([]);
      expect(calls).toBe(2);
    }).pipe(
      Effect.provide(
        live(() =>
          Effect.suspend(() =>
            ++calls === 1
              ? Effect.fail(new Rejected({ reason: "Slack did not respond" }))
              : Effect.succeed(THREAD)
          )
        )
      )
    )
  );
});

test("an expired cached page does not hide revoked authentication", async () => {
  let calls = 0;
  await Effect.runPromise(
    Effect.gen(function* () {
      const service = yield* TaskCommentsService;
      yield* read(service);
      yield* TestClock.adjust("21 seconds");
      const result = yield* Effect.either(read(service));
      expect(result).toMatchObject({ _tag: "Left", left: { reconnect: true } });
    }).pipe(
      Effect.provide(
        live(() =>
          Effect.suspend(() =>
            ++calls === 1
              ? Effect.succeed(THREAD)
              : Effect.fail(
                  new Rejected({
                    reason: "Reconnect Slack to keep going",
                    reconnect: true,
                  })
                )
          )
        )
      ),
      Effect.provide(TestContext.TestContext)
    )
  );
});

test("warm pages are reused but workspaces, accounts, files, tasks and cursors remain isolated", async () => {
  let calls = 0;
  await Effect.runPromise(
    Effect.gen(function* () {
      const service = yield* TaskCommentsService;
      yield* read(service);
      yield* read(service);
      expect(calls).toBe(1);
      yield* read(service, ExternalId.make("Rec2"));
      yield* read(service, ITEM, "bob");
      yield* read(service, ITEM, "alice", "1700000000.000002");
      yield* service.comments(
        SESSION,
        CHANNEL,
        ExternalId.make("FOTHER"),
        ITEM
      );
      yield* service.comments(
        { ...SESSION, organizationId: "other" },
        CHANNEL,
        FILE,
        ITEM
      );
      expect(calls).toBe(6);
      expect(
        Exit.isFailure(
          yield* Effect.exit(
            service.comments(
              SESSION,
              ConversationId.make("chcv_forbidden"),
              FILE,
              ITEM
            )
          )
        )
      ).toBe(true);
      expect(calls).toBe(6);
    }).pipe(
      Effect.provide(
        live(() =>
          Effect.sync(() => {
            calls += 1;
            return THREAD;
          })
        )
      )
    )
  );
});

test("cancelling an opening pane does not cancel another reader's shared request", async () => {
  let calls = 0;
  const started = await Effect.runPromise(Deferred.make<void>());
  const release = await Effect.runPromise(Deferred.make<void>());
  await Effect.runPromise(
    Effect.gen(function* () {
      const service = yield* TaskCommentsService;
      const first = yield* Effect.fork(read(service));
      yield* Deferred.await(started);
      const second = yield* Effect.fork(read(service));
      yield* Effect.yieldNow();
      yield* Fiber.interrupt(first);
      const third = yield* Effect.fork(read(service));
      yield* Effect.yieldNow();
      yield* Deferred.succeed(release, undefined);
      yield* Fiber.join(second);
      yield* Fiber.join(third);
      expect(calls).toBe(1);
    }).pipe(
      Effect.provide(
        live(() =>
          Effect.gen(function* () {
            calls += 1;
            yield* Deferred.succeed(started, undefined);
            yield* Deferred.await(release);
            return THREAD;
          })
        )
      )
    )
  );
});

test("each caller is authenticated before joining a flight or reading a warm page", async () => {
  let allowed = true;
  const started = await Effect.runPromise(Deferred.make<void>());
  const release = await Effect.runPromise(Deferred.make<void>());
  await Effect.runPromise(
    Effect.gen(function* () {
      const service = yield* TaskCommentsService;
      const first = yield* Effect.fork(read(service));
      yield* Deferred.await(started);
      allowed = false;
      expect(yield* Effect.either(read(service))).toMatchObject({
        _tag: "Left",
        left: { reconnect: true },
      });
      yield* Deferred.succeed(release, undefined);
      yield* Fiber.join(first);
      expect(yield* Effect.either(read(service))).toMatchObject({
        _tag: "Left",
        left: { reconnect: true },
      });
    }).pipe(
      Effect.provide(
        live(
          () =>
            Effect.gen(function* () {
              yield* Deferred.succeed(started, undefined);
              yield* Deferred.await(release);
              return THREAD;
            }),
          () =>
            allowed
              ? Effect.void
              : Effect.fail(
                  new Rejected({
                    reason: "Reconnect Slack to keep going",
                    reconnect: true,
                  })
                )
        )
      )
    )
  );
});

test("remembering a thread forgets threads older than the freshness window", () => {
  const entries = new Map([
    ["old", { at: 0 }],
    ["recent", { at: 15_000 }],
  ]);
  expect([...rememberFresh(entries, "new", { at: 25_000 }).keys()]).toEqual([
    "recent",
    "new",
  ]);
});
