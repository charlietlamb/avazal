import { describe, expect, test } from "bun:test";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import type {
  TaskComments,
  TaskCommentThread,
} from "@avazal/schema/tasks/comments";
import { Effect, Fiber, TestClock, TestContext } from "effect";
import { readTaskComments } from "@/tasks/api/task-comments-read";
import type { TaskSourceKey } from "@/tasks/api/tasks-queries";

const key: TaskSourceKey = {
  workspaceId: ChatWorkspaceId.make("chws_test"),
  conversationId: ConversationId.make("chcv_test"),
  fileId: ExternalId.make("F_test"),
};
const itemId = ExternalId.make("item");
const comments: TaskComments = {
  messages: [],
  members: [],
  hasMore: false,
  nextCursor: null,
};
const thread: TaskCommentThread = {
  messages: [],
  hasMore: false,
  nextCursor: null,
};

for (const stage of ["desktop", "normalization"] as const) {
  describe(`${stage} comments read`, () => {
    test("a hanging read reaches server fallback after a finite deadline", () =>
      Effect.runPromise(
        Effect.gen(function* () {
          let reads = 0;
          let normalizationSignal: AbortSignal | undefined;
          const backend = {
            readTaskCommentThread: () =>
              stage === "desktop"
                ? new Promise<TaskCommentThread | null>(() => undefined)
                : Promise.resolve(thread),
            postTaskCommentThread: (
              ...args: [unknown, unknown, unknown, unknown, AbortSignal?]
            ) => {
              normalizationSignal = args[4];
              return new Promise<TaskComments>(() => undefined);
            },
            fetchTaskComments: () => {
              reads += 1;
              return Promise.resolve(comments);
            },
          };
          const fiber = yield* Effect.fork(
            readTaskComments(backend, key, itemId)
          );
          yield* TestClock.adjust("30 seconds");
          expect(yield* Fiber.join(fiber)).toEqual(comments);
          expect(reads).toBe(1);
          if (stage === "normalization") {
            expect(normalizationSignal?.aborted).toBe(true);
          }
        }).pipe(Effect.provide(TestContext.TestContext))
      ));

    test("cancelling a hanging read never starts fallback", () =>
      Effect.runPromise(
        Effect.gen(function* () {
          let reads = 0;
          const backend = {
            readTaskCommentThread: () =>
              stage === "desktop"
                ? new Promise<TaskCommentThread | null>(() => undefined)
                : Promise.resolve(thread),
            postTaskCommentThread: () =>
              new Promise<TaskComments>(() => undefined),
            fetchTaskComments: () => {
              reads += 1;
              return Promise.resolve(comments);
            },
          };
          const fiber = yield* Effect.fork(
            readTaskComments(backend, key, itemId)
          );
          yield* TestClock.adjust("1 second");
          yield* Fiber.interrupt(fiber);
          yield* TestClock.adjust("1 minute");
          expect(reads).toBe(0);
        }).pipe(Effect.provide(TestContext.TestContext))
      ));
  });
}

test("a hanging server fallback becomes an error instead of empty comments", () =>
  Effect.runPromise(
    Effect.gen(function* () {
      let serverSignal: AbortSignal | undefined;
      const backend = {
        readTaskCommentThread: () => Promise.resolve(null),
        postTaskCommentThread: () => Promise.resolve(comments),
        fetchTaskComments: (
          _conversationId: unknown,
          _fileId: unknown,
          _itemId: unknown,
          signal?: AbortSignal
        ) => {
          serverSignal = signal;
          return new Promise<TaskComments>(() => undefined);
        },
      };
      const fiber = yield* Effect.fork(
        readTaskComments(backend, key, itemId).pipe(Effect.either)
      );
      yield* TestClock.adjust("30 seconds");
      const result = yield* Fiber.join(fiber);
      expect(result._tag).toBe("Left");
      expect(serverSignal?.aborted).toBe(true);
    }).pipe(Effect.provide(TestContext.TestContext))
  ));

test("opaque forward cursors resume only through the server and retain continuation metadata", async () => {
  const cursor = "comments:7e315240-d8d3-4ed1-b6e6-dd714c64dba8";
  const page: TaskComments = {
    ...comments,
    continuation: { direction: "newer", availableAt: new Date(60_000) },
    hasMore: true,
    nextCursor: cursor,
  };
  const calls: string[] = [];
  const backend = {
    readTaskCommentThread: () => {
      calls.push("desktop");
      return Promise.resolve(thread);
    },
    postTaskCommentThread: () => {
      calls.push("normalization");
      return Promise.resolve(comments);
    },
    fetchTaskComments: (
      _conversation: unknown,
      _file: unknown,
      _item: unknown,
      _signal?: AbortSignal,
      next?: string
    ) => {
      calls.push(next ?? "first");
      return Promise.resolve(page);
    },
  };
  expect(
    await Effect.runPromise(readTaskComments(backend, key, itemId, cursor))
  ).toEqual(page);
  expect(calls).toEqual([cursor]);
});

test("numeric older cursors retain the desktop normalization path", async () => {
  const calls: string[] = [];
  const backend = {
    readTaskCommentThread: (
      _workspace: unknown,
      _file: unknown,
      _item: unknown,
      cursor?: string
    ) => {
      calls.push(cursor ?? "first");
      return Promise.resolve(thread);
    },
    postTaskCommentThread: () => {
      calls.push("normalization");
      return Promise.resolve(comments);
    },
    fetchTaskComments: () => {
      calls.push("server");
      return Promise.resolve(comments);
    },
  };
  expect(
    await Effect.runPromise(
      readTaskComments(backend, key, itemId, "123.000001")
    )
  ).toEqual(comments);
  expect(calls).toEqual(["123.000001", "normalization"]);
});
