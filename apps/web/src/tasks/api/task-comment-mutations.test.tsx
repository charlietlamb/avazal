import { expect, mock, spyOn, test } from "bun:test";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { TaskComments } from "@avazal/schema/tasks/comments";
import {
  type InfiniteData,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { blankMessage } from "@/chat/messages/blank-message";
import {
  API_SURFACES_BACKEND,
  type SurfacesBackend,
  SurfacesBackendContext,
} from "@/chat/surfaces/surfaces-backend";
import { ApiError } from "@/lib/network/api";
import { useCommentOnTask } from "@/tasks/api/task-comment-mutations";
import { taskCommentsKey } from "@/tasks/api/tasks-queries";

const key = {
  workspaceId: null,
  conversationId: ConversationId.make("chcv_mutation-recovery"),
  fileId: ExternalId.make("file-1"),
};
const itemId = ExternalId.make("item-1");
const queryKey = taskCommentsKey(key, itemId);
const message = blankMessage({
  conversationId: key.conversationId,
  id: ExternalId.make("saved-comment"),
  author: { _tag: "Unknown" },
  sentAt: new Date(0),
  content: { blocks: [] },
});
const attempt = {
  clientMessageId: crypto.randomUUID(),
  firstAttemptAt: new Date(),
  retry: false,
};
const deferred = <T,>() => {
  let resolve: (value: T) => void = () => undefined;
  let reject: (error: Error) => void = () => undefined;
  const promise = new Promise<T>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
};

function setup(
  commentOnTask: SurfacesBackend["commentOnTask"],
  commentThroughDesktop?: SurfacesBackend["commentThroughDesktop"]
) {
  const source = commentThroughDesktop
    ? { ...key, workspaceId: ChatWorkspaceId.make("chws_mutation-recovery") }
    : key;
  const queryKey = taskCommentsKey(source, itemId);
  const client = new QueryClient();
  client.setQueryData<InfiniteData<TaskComments>>(queryKey, {
    pages: [{ messages: [], members: [], hasMore: false, nextCursor: null }],
    pageParams: [undefined],
  });
  let post: ReturnType<typeof useCommentOnTask> | undefined;
  function Probe() {
    post = useCommentOnTask(source, itemId, "Slack");
    return null;
  }
  renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <SurfacesBackendContext
        value={{
          ...API_SURFACES_BACKEND,
          commentOnTask,
          ...(commentThroughDesktop ? { commentThroughDesktop } : {}),
        }}
      >
        <Probe />
      </SurfacesBackendContext>
    </QueryClientProvider>
  );
  if (post === undefined) {
    throw new Error("Comment mutation did not render");
  }
  const failRead = () => {
    const query = client.getQueryCache().find({ queryKey, exact: true });
    query?.setState({
      status: "error",
      error: new ApiError("/comments", 401, null, null),
      errorUpdatedAt: Date.now(),
    });
    return client.getQueryState(queryKey);
  };
  return { client, post, failRead, queryKey };
}

for (const outcome of ["saved", "desktop", "rejected"] as const) {
  test(`late ${outcome} settlement cannot clear a concurrent access read failure`, async () => {
    const pending = deferred<ChatMessage>();
    const started = deferred<void>();
    const backend = mock(() => {
      started.resolve();
      return pending.promise;
    });
    const desktop = mock(async () => {
      started.resolve();
      await pending.promise;
      return true;
    });
    const { client, post, failRead, queryKey } = setup(
      backend,
      outcome === "desktop" ? desktop : undefined
    );
    const invalidate = spyOn(client, "invalidateQueries");
    try {
      const sending = post(message.content, attempt);
      await started.promise;
      const failed = failRead();
      if (outcome === "rejected") {
        pending.reject(new ApiError("/comments", 403, null, null));
      } else {
        pending.resolve(message);
      }
      await sending;
      expect(client.getQueryState(queryKey)).toEqual(failed);
      expect(invalidate).not.toHaveBeenCalled();
      expect(backend).toHaveBeenCalledTimes(outcome === "desktop" ? 0 : 1);
    } finally {
      invalidate.mockRestore();
      client.clear();
    }
  });
}

test("access loss during asynchronous optimistic preparation blocks cache patches and backend calls", async () => {
  const backend = mock(() => Promise.resolve(message));
  const { client, post, failRead } = setup(backend);
  const preparation = deferred<void>();
  const started = deferred<void>();
  const cancel = spyOn(client, "cancelQueries").mockImplementation(() => {
    started.resolve();
    return preparation.promise;
  });
  const invalidate = spyOn(client, "invalidateQueries");
  try {
    const sending = post(message.content, attempt);
    await started.promise;
    const failed = failRead();
    preparation.resolve();
    expect(await sending).toBe("rejected");
    expect(client.getQueryState(queryKey)).toEqual(failed);
    expect(backend).not.toHaveBeenCalled();
    expect(invalidate).not.toHaveBeenCalled();
  } finally {
    cancel.mockRestore();
    invalidate.mockRestore();
    client.clear();
  }
});

test("access loss during desktop preparation prevents a server fallback write", async () => {
  const pending = deferred<boolean>();
  const started = deferred<void>();
  const backend = mock(() => Promise.resolve(message));
  const desktop = mock(() => {
    started.resolve();
    return pending.promise;
  });
  const { client, post, failRead, queryKey } = setup(backend, desktop);
  const invalidate = spyOn(client, "invalidateQueries");
  try {
    const sending = post(message.content, attempt);
    await started.promise;
    const failed = failRead();
    pending.resolve(false);
    expect(await sending).toBe("rejected");
    expect(client.getQueryState(queryKey)).toEqual(failed);
    expect(backend).not.toHaveBeenCalled();
    expect(invalidate).not.toHaveBeenCalled();
  } finally {
    invalidate.mockRestore();
    client.clear();
  }
});
