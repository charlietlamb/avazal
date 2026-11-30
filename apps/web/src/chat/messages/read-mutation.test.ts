import { afterEach, expect, spyOn, test } from "bun:test";
import type { MessagePage, SidebarPage } from "@avazal/schema/chat/api/read";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import {
  MutationObserver,
  QueryClient,
  QueryObserver,
} from "@tanstack/react-query";
import { chatKeys } from "@/chat/data/chat-keys";
import { invalidateChat } from "@/chat/data/invalidate-chat";
import { type ReadVars, readMutation } from "@/chat/messages/read-mutation";
import type { AppErrorTag } from "@/errors/app-error";
import { ApiError } from "@/lib/network/api";
import { makeQueryClient } from "@/lib/network/make-query-client";

const workspaceId = ChatWorkspaceId.make("chws_read");
const conversationId = ConversationId.make("chcv_read");
const messagesKey = chatKeys.messages(workspaceId, conversationId);
const sidebarKey = chatKeys.sidebar(workspaceId);
const cursor = (id: string) => ({
  conversationId,
  messageId: ExternalId.make(id),
  at: new Date(Number(id) * 1000),
});
const page = (id: string) =>
  ({ messages: [], readCursor: cursor(id) }) as unknown as MessagePage;
const sidebar = (unread: number) =>
  ({
    rows: [{ conversation: { id: conversationId }, unread, mentions: 0 }],
  }) as unknown as SidebarPage;
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const deferred = <T>() => {
  let resolve: (value: T) => void = () => undefined;
  let reject: (error: Error) => void = () => undefined;
  const promise = new Promise<T>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
};
const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) {
    cleanup();
  }
});
const setup = () => {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: Number.POSITIVE_INFINITY },
    },
  });
  client.setQueryData(messagesKey, page("1"));
  client.setQueryData(sidebarKey, sidebar(1));
  let aborted = 0;
  const watch = <T>(queryKey: readonly unknown[]) => {
    const reads: ReturnType<typeof deferred<T>>[] = [];
    const observer = new QueryObserver(client, {
      queryKey,
      queryFn: ({ signal }) => {
        signal.addEventListener("abort", () => {
          aborted++;
        });
        const read = deferred<T>();
        reads.push(read);
        return read.promise;
      },
    });
    cleanups.push(observer.subscribe(() => undefined));
    return reads;
  };
  const messages = watch<MessagePage>(messagesKey);
  const sidebars = watch<SidebarPage>(sidebarKey);
  cleanups.push(() => client.clear());
  const cancel = spyOn(client, "cancelQueries");
  const vars: ReadVars = {
    body: { conversationId, messageId: ExternalId.make("2"), unread: false },
    cursor: cursor("2"),
    unread: 0,
  };
  return { client, messages, sidebars, cancel, vars, aborted: () => aborted };
};

test("auto-read does not cancel send-triggered reads and awaits post-write reconciliation", async () => {
  const { client, messages, sidebars, cancel, vars, aborted } = setup();
  const sendRefresh = Promise.all([
    invalidateChat(client, messagesKey),
    invalidateChat(client, sidebarKey),
  ]);
  await tick();
  const write = deferred<void>();
  let settled = false;
  const pending = new MutationObserver(
    client,
    readMutation(client, workspaceId, () => write.promise)
  )
    .mutate(vars)
    .then(() => {
      settled = true;
    });
  await tick();
  expect(cancel).not.toHaveBeenCalled();
  expect(aborted()).toBe(0);
  expect(client.getQueryData<MessagePage>(messagesKey)?.readCursor).toEqual(
    cursor("1")
  );
  write.resolve();
  await tick();
  const remote = Promise.all([
    invalidateChat(client, messagesKey),
    invalidateChat(client, sidebarKey),
  ]);
  messages[0]?.resolve(page("1"));
  sidebars[0]?.resolve(sidebar(1));
  await tick();
  expect(messages).toHaveLength(2);
  expect(sidebars).toHaveLength(2);
  expect(settled).toBe(false);
  messages[1]?.resolve(page("2"));
  sidebars[1]?.resolve(sidebar(0));
  await Promise.all([sendRefresh, pending, remote]);
  expect(messages).toHaveLength(2);
  expect(sidebars).toHaveLength(2);
  expect(aborted()).toBe(0);
  expect(client.getQueryData<MessagePage>(messagesKey)?.readCursor).toEqual(
    cursor("2")
  );
  expect(client.getQueryState(messagesKey)?.isInvalidated).toBe(false);
});

test.each([
  false,
  true,
])("read settlement without SSE reconciles without snapshot rollback, failed=%s", async (failed) => {
  const { client, messages, sidebars, cancel, vars } = setup();
  const write = deferred<void>();
  const pending = new MutationObserver(
    client,
    readMutation(client, workspaceId, () => write.promise)
  )
    .mutate(vars)
    .catch(() => undefined);
  await tick();
  client.setQueryData(messagesKey, page("3"));
  if (failed) {
    write.reject(new Error("offline"));
  } else {
    write.resolve();
  }
  await tick();
  expect(cancel).not.toHaveBeenCalled();
  expect(client.getQueryData<MessagePage>(messagesKey)?.readCursor).toEqual(
    cursor("3")
  );
  expect(messages).toHaveLength(1);
  expect(sidebars).toHaveLength(1);
  messages[0]?.resolve(page("3"));
  sidebars[0]?.resolve(sidebar(0));
  await pending;
  expect(client.getQueryData<MessagePage>(messagesKey)?.readCursor).toEqual(
    cursor("3")
  );
});

test("explicit mark unread still patches at once and rolls back a failed write", async () => {
  const { client, messages, sidebars, vars } = setup();
  const write = deferred<void>();
  const pending = new MutationObserver(
    client,
    readMutation(client, workspaceId, () => write.promise)
  )
    .mutate({
      ...vars,
      body: { ...vars.body, unread: true },
      cursor: cursor("0"),
      unread: 2,
    })
    .catch(() => undefined);
  await tick();
  expect(client.getQueryData<MessagePage>(messagesKey)?.readCursor).toEqual(
    cursor("0")
  );
  expect(client.getQueryData<SidebarPage>(sidebarKey)?.rows[0]?.unread).toBe(2);
  write.reject(new Error("offline"));
  await tick();
  expect(client.getQueryData<MessagePage>(messagesKey)?.readCursor).toEqual(
    cursor("1")
  );
  messages[0]?.resolve(page("1"));
  sidebars[0]?.resolve(sidebar(1));
  await pending;
});

test("a read of a message the server no longer has shows no toast", async () => {
  const toasts: AppErrorTag[] = [];
  const client = makeQueryClient({
    rules: [],
    toasts: {
      appError: (error) => toasts.push(error._tag),
      present: () => undefined,
    },
  });
  const failed = (status: number) =>
    new MutationObserver(
      client,
      readMutation(client, workspaceId, () =>
        Promise.reject(new ApiError("/v1/realtime/read", status))
      )
    )
      .mutate({
        body: {
          conversationId,
          messageId: ExternalId.make("9"),
          unread: false,
        },
        cursor: null,
        unread: 0,
      })
      .catch(() => undefined);
  await failed(404);
  await failed(500);
  expect(toasts).toEqual(["ServerError"]);
});
