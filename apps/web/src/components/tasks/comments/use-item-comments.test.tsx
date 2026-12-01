import { expect, mock, test } from "bun:test";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { TaskComments } from "@avazal/schema/tasks/comments";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { blankMessage } from "@/chat/messages/blank-message";
import {
  API_SURFACES_BACKEND,
  SurfacesBackendContext,
} from "@/chat/surfaces/surfaces-backend";
import { CommentList } from "@/components/tasks/comments/comment-list";
import {
  type ItemComments,
  useItemComments,
} from "@/components/tasks/comments/use-item-comments";
import { ApiError } from "@/lib/network/api";
import { taskCommentsKey } from "@/tasks/api/tasks-queries";

const key = {
  workspaceId: null,
  conversationId: ConversationId.make("chcv_comments-test"),
  fileId: ExternalId.make("file-1"),
};
const itemId = ExternalId.make("item-1");
const message = blankMessage({
  conversationId: key.conversationId,
  id: ExternalId.make("comment-1"),
  author: { _tag: "Unknown" },
  sentAt: new Date("2026-11-30T10:00:00Z"),
  content: {
    blocks: [
      { _tag: "Section", inlines: [{ _tag: "Text", text: "Cached comment" }] },
    ],
  },
});
const page: TaskComments = {
  messages: [],
  members: [],
  hasMore: true,
  nextCursor: "older",
};

function snapshot(
  cached: TaskComments | null,
  error?: unknown,
  renderList = true,
  failedPage: "forward" | null = null
) {
  const client = new QueryClient();
  const queryKey = taskCommentsKey(key, itemId);
  if (cached !== null) {
    client.setQueryData(queryKey, { pages: [cached], pageParams: [undefined] });
  }
  const query = client
    .getQueryCache()
    .build<unknown, unknown>(client, { queryKey });
  if (error !== undefined) {
    query.setState({
      status: "error",
      error,
      errorUpdatedAt: Date.now(),
      fetchMeta: failedPage && { fetchMore: { direction: failedPage } },
    });
  }
  let thread: ItemComments | undefined;
  function Probe() {
    thread = useItemComments(key, itemId, true);
    if (!renderList) {
      return null;
    }
    return (
      <CommentList
        comments={thread}
        empty="No comments yet."
        painted
        unavailableNote="Comments aren’t available for this item."
      />
    );
  }
  const html = renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <Probe />
    </QueryClientProvider>
  );
  client.clear();
  if (thread === undefined) {
    throw new Error("Comments hook did not render");
  }
  return { thread, html };
}

test("a failed refresh of cached empty comments never claims the thread is empty", () => {
  const { html, thread } = snapshot(page, new TypeError("Failed to fetch"));
  expect(html).toContain("Couldn’t load comments.");
  expect(html).not.toContain("No comments yet.");
  expect(thread.refreshFailed).toBe(true);
  expect(thread.hasMore).toBe(false);
  expect(thread.canWrite).toBe(false);
});

test("a cold comments failure is an error, not loading or an empty result", () => {
  const { html, thread } = snapshot(
    null,
    new Error("Malformed comments payload")
  );
  expect(html).toContain("Couldn’t load comments.");
  expect(html).not.toContain("No comments yet.");
  expect(thread.comments).toBeNull();
  expect(thread.loading).toBe(false);
});

test("transient errors retain cached nonempty comments while blocking pagination and posting", async () => {
  const { thread } = snapshot(
    { ...page, messages: [message] },
    new ApiError("/comments", 503, null, null),
    false
  );
  expect(thread.comments?.messages).toEqual([message]);
  expect(thread.refreshFailed).toBe(true);
  expect(thread.unavailable).toBe(false);
  expect(thread.hasMore).toBe(false);
  expect(thread.loadMore()).toBeUndefined();
  expect(
    await thread.post(message.content, {
      clientMessageId: crypto.randomUUID(),
      firstAttemptAt: new Date(),
      retry: false,
    })
  ).toBe("rejected");
});

for (const status of [401, 403, 404]) {
  test(`access failure ${status} redacts cached comments and members`, () => {
    const { html, thread } = snapshot(
      { ...page, messages: [message] },
      new ApiError("/comments", status, null, null)
    );
    expect(html).not.toContain("Cached comment");
    expect(html).not.toContain("No comments yet.");
    expect(html).toContain("Comments aren’t available for this item.");
    expect(thread.comments).toBeNull();
    expect(thread.unavailable).toBe(true);
    expect(thread.canWrite).toBe(false);
    expect(thread.hasMore).toBe(false);
  });
}

test("legacy Slack busy failures expose a disabled cooldown-respecting explicit retry", () => {
  const { html, thread } = snapshot(
    page,
    new ApiError(
      "/comments",
      422,
      {
        _tag: "ChatRejected",
        reason: "Slack is busy. Try again in 60s",
      },
      null
    )
  );
  expect(html).toContain("Retry in 60s");
  expect(html).toContain("disabled");
  expect(thread.retryDisabled).toBe(true);
  expect(thread.retry()).toBeUndefined();
});

test("a successful empty response can show the empty state and enable comments actions", () => {
  const { html, thread } = snapshot(page);
  expect(html).toContain("No comments yet.");
  expect(html).not.toContain("Couldn’t");
  expect(thread.hasMore).toBe(true);
  expect(thread.canWrite).toBe(true);
});

for (const body of [
  {
    _tag: "ChatRejected",
    code: "not_visible",
    reason: "Slack can no longer see this",
  },
  { _tag: "ChatRejected", reconnect: true, reason: "Reconnect Slack" },
]) {
  test(`provider access loss redacts cached comments: ${body.reason}`, () => {
    const { thread, html } = snapshot(
      { ...page, messages: [message] },
      new ApiError("/comments", 422, body, null)
    );
    expect(thread.comments).toBeNull();
    expect(thread.unavailable).toBe(true);
    expect(html).not.toContain("Cached comment");
  });
}

test("a malformed successful payload retains prior comments rather than becoming empty or denied", () => {
  const { thread } = snapshot(
    { ...page, messages: [message] },
    new ApiError("/comments", 200, { _tag: "ParseError" }, null),
    false
  );
  expect(thread.comments?.messages).toEqual([message]);
  expect(thread.refreshFailed).toBe(true);
  expect(thread.unavailable).toBe(false);
  expect(thread.canWrite).toBe(false);
});

test("a retained post callback rejects after the comments read loses access", async () => {
  const client = new QueryClient();
  const queryKey = taskCommentsKey(key, itemId);
  client.setQueryData(queryKey, { pages: [page], pageParams: [undefined] });
  const commentOnTask = mock(() => Promise.resolve(message));
  let retainedPost: ItemComments["post"] | undefined;
  function Probe() {
    const thread = useItemComments(key, itemId, true);
    expect(thread.canWrite).toBe(true);
    retainedPost = thread.post;
    return null;
  }
  try {
    renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <SurfacesBackendContext
          value={{ ...API_SURFACES_BACKEND, commentOnTask }}
        >
          <Probe />
        </SurfacesBackendContext>
      </QueryClientProvider>
    );
    client
      .getQueryCache()
      .find({ queryKey, exact: true })
      ?.setState({
        status: "error",
        error: new ApiError("/comments", 401, null, null),
        errorUpdatedAt: Date.now(),
      });
    expect(client.getQueryState(queryKey)?.status).toBe("error");
    if (retainedPost === undefined) {
      throw new Error("Comments hook did not render");
    }
    expect(
      await retainedPost(message.content, {
        clientMessageId: crypto.randomUUID(),
        firstAttemptAt: new Date(),
        retry: false,
      })
    ).toBe("rejected");
    expect(commentOnTask).not.toHaveBeenCalled();
  } finally {
    client.clear();
  }
});

test("a failed newer page keeps the thread readable and retryable", () => {
  const { thread } = snapshot(
    { ...page, messages: [message] },
    new ApiError("/comments", 500, null, null),
    false,
    "forward"
  );
  expect(thread.comments?.messages).toEqual([message]);
  expect(thread.refreshFailed).toBe(false);
  expect(thread.loadMoreFailed).toBe(true);
  expect(thread.hasMore).toBe(true);
});
