import { expect, test } from "bun:test";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import type {
  TaskComments,
  TaskCommentThread,
} from "@avazal/schema/tasks/comments";
import { InfiniteQueryObserver, QueryClient } from "@tanstack/react-query";
import { API_SURFACES_BACKEND } from "@/chat/surfaces/surfaces-backend";
import { ApiError } from "@/lib/network/api";
import { taskCommentsQuery } from "@/tasks/api/tasks-queries";

const key = {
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
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

test("manual retry repeats every read stage and preserves cached comments on background failure", async () => {
  const client = new QueryClient();
  let fail = false;
  const calls = { desktop: 0, normalization: 0, server: 0 };
  const denied = new ApiError("comments", 403);
  const backend = {
    ...API_SURFACES_BACKEND,
    readTaskCommentThread: () => {
      calls.desktop += 1;
      return Promise.resolve(thread);
    },
    postTaskCommentThread: () => {
      calls.normalization += 1;
      return fail
        ? Promise.reject(new Error("normalization failed"))
        : Promise.resolve(comments);
    },
    fetchTaskComments: () => {
      calls.server += 1;
      return Promise.reject(denied);
    },
  };
  const observer = new InfiniteQueryObserver(
    client,
    taskCommentsQuery(backend, key, itemId)
  );
  const unsubscribe = observer.subscribe(() => undefined);
  try {
    await observer.refetch();
    const cached = observer.getCurrentResult().data;
    fail = true;
    await observer.refetch();
    expect(observer.getCurrentResult().data).toBe(cached);
    expect(observer.getCurrentResult().isRefetchError).toBe(true);
    expect(observer.getCurrentResult().error).toBe(denied);
    fail = false;
    await observer.refetch();
    expect(observer.getCurrentResult().isError).toBe(false);
    expect(calls).toEqual({ desktop: 3, normalization: 3, server: 1 });
  } finally {
    unsubscribe();
    client.clear();
  }
});

test("query cancellation stops late bridge completion before normalization or fallback", async () => {
  const client = new QueryClient();
  let finish: (thread: TaskCommentThread) => void = () => undefined;
  let reads = 0;
  const backend = {
    ...API_SURFACES_BACKEND,
    readTaskCommentThread: () =>
      new Promise<TaskCommentThread>((resolve) => {
        finish = resolve;
      }),
    postTaskCommentThread: () => {
      reads += 1;
      return Promise.resolve(comments);
    },
    fetchTaskComments: () => {
      reads += 1;
      return Promise.resolve(comments);
    },
  };
  const options = taskCommentsQuery(backend, key, itemId);
  const observer = new InfiniteQueryObserver(client, options);
  const unsubscribe = observer.subscribe(() => undefined);
  try {
    await settle();
    await client.cancelQueries({ queryKey: options.queryKey });
    finish(thread);
    await settle();
    expect(reads).toBe(0);
    expect(observer.getCurrentResult().fetchStatus).toBe("idle");
    expect(observer.getCurrentResult().data).toBeUndefined();
  } finally {
    unsubscribe();
    client.clear();
  }
});

test("query cancellation aborts an already running server fallback", async () => {
  const client = new QueryClient();
  let serverSignal: AbortSignal | undefined;
  const backend = {
    ...API_SURFACES_BACKEND,
    readTaskCommentThread: () => Promise.resolve(null),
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
  const options = taskCommentsQuery(backend, key, itemId);
  const observer = new InfiniteQueryObserver(client, options);
  const unsubscribe = observer.subscribe(() => undefined);
  try {
    await settle();
    expect(serverSignal?.aborted).toBe(false);
    await client.cancelQueries({ queryKey: options.queryKey });
    expect(serverSignal?.aborted).toBe(true);
    expect(observer.getCurrentResult().data).toBeUndefined();
  } finally {
    unsubscribe();
    client.clear();
  }
});
