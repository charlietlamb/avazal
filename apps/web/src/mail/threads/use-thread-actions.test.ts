import { describe, expect, test } from "bun:test";
import type { ThreadDetail } from "@avazal/schema/mail/ai";
import type { InboxPage } from "@avazal/schema/mail/api/inbox";
import {
  MutationObserver,
  QueryClient,
  QueryObserver,
} from "@tanstack/react-query";
import { NO_EDITS } from "@/components/dev/mail/fixtures/mail-fixture-edits";
import { fixtureInbox } from "@/components/dev/mail/fixtures/mail-fixtures";
import { inboxQuery, threadQuery } from "@/mail/data/mail-queries";
import type { MailView } from "@/mail/state/mail-view";
import { freshestRow } from "@/mail/threads/cached-thread-row";
import { threadActionMutation } from "@/mail/threads/use-thread-actions";

const VIEW: MailView = { tab: "needs_reply" };

const fixturePage = (view: MailView): InboxPage => {
  const inbox = fixtureInbox("default", view, NO_EDITS);
  if (inbox.status !== "ready") {
    throw new Error("the default fixture is ready");
  }
  return inbox.page;
};

const deferred = () => {
  let resolve: () => void = () => undefined;
  let reject: (error: Error) => void = () => undefined;
  const promise = new Promise<void>((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  return { promise, resolve, reject };
};

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const subjects = (client: QueryClient) =>
  client
    .getQueryData<InboxPage>(inboxQuery(VIEW).queryKey)
    ?.threads.map((thread) => thread.subject);

describe("threadActionMutation", () => {
  test("a finished archive does not bring back a thread whose archive is still in flight", async () => {
    const server = fixturePage(VIEW);
    const [first, second] = server.threads;
    let serverThreads = server.threads;
    let fetches = 0;
    const client = new QueryClient();
    const observer = new QueryObserver(client, {
      queryKey: inboxQuery(VIEW).queryKey,
      queryFn: () => {
        fetches += 1;
        return { ...server, threads: serverThreads };
      },
      staleTime: 0,
    });
    const unsubscribe = observer.subscribe(() => undefined);
    await settle();
    const requests = new Map<string, ReturnType<typeof deferred>>([
      [first?.id ?? "", deferred()],
      [second?.id ?? "", deferred()],
    ]);
    const options = threadActionMutation(client, ({ threadId }) => {
      const done = requests.get(threadId);
      return (done?.promise ?? Promise.resolve()).then(() => {
        serverThreads = serverThreads.filter((row) => row.id !== threadId);
      });
    });
    const archiveFirst = new MutationObserver(client, options).mutate({
      threadId: first?.id ?? "",
      action: "archive",
    });
    const archiveSecond = new MutationObserver(client, options).mutate({
      threadId: second?.id ?? "",
      action: "archive",
    });
    await settle();
    const beforeFirstSettles = fetches;
    requests.get(first?.id ?? "")?.resolve();
    await archiveFirst;
    await settle();
    expect({
      refetchedWhileSecondPending: fetches - beforeFirstSettles,
      shown: subjects(client),
    }).toEqual({
      refetchedWhileSecondPending: 0,
      shown: server.threads.slice(2).map((row) => row.subject),
    });
    requests.get(second?.id ?? "")?.resolve();
    await archiveSecond;
    await settle();
    expect({
      refetchedAfterBoth: fetches - beforeFirstSettles,
      shown: subjects(client),
    }).toEqual({
      refetchedAfterBoth: 1,
      shown: server.threads.slice(2).map((row) => row.subject),
    });
    unsubscribe();
  });

  test("a failed archive leaves another archive still in flight hidden", async () => {
    const server = fixturePage(VIEW);
    const [first, second] = server.threads;
    const client = new QueryClient({
      defaultOptions: { mutations: { retry: false } },
    });
    client.setQueryData(inboxQuery(VIEW).queryKey, server);
    const failing = deferred();
    const pending = deferred();
    const options = threadActionMutation(client, ({ threadId }) =>
      threadId === first?.id ? failing.promise : pending.promise
    );
    const archiveFirst = new MutationObserver(client, options)
      .mutate({ threadId: first?.id ?? "", action: "archive" })
      .catch(() => undefined);
    new MutationObserver(client, options)
      .mutate({ threadId: second?.id ?? "", action: "archive" })
      .catch(() => undefined);
    await settle();
    failing.reject(new Error("500"));
    await archiveFirst;
    await settle();
    expect(subjects(client)?.includes(second?.subject ?? "")).toBe(false);
    pending.resolve();
  });
});

describe("freshestRow", () => {
  test("prefers the most recently fetched copy of a thread over a stale page", () => {
    const page = fixturePage(VIEW);
    const row = page.threads[0];
    const client = new QueryClient();
    const otherView: MailView = { tab: "updates" };
    client.setQueryData(
      inboxQuery(otherView).queryKey,
      {
        ...page,
        threads: page.threads.map((thread) =>
          thread.id === row?.id ? { ...thread, unread: false } : thread
        ),
      },
      { updatedAt: 1000 }
    );
    client.setQueryData(
      inboxQuery(VIEW).queryKey,
      {
        ...page,
        threads: page.threads.map((thread) =>
          thread.id === row?.id ? { ...thread, unread: true } : thread
        ),
      },
      { updatedAt: 2000 }
    );
    expect(freshestRow(client, row?.id ?? "")?.unread).toBe(true);
    client.setQueryData<ThreadDetail>(
      threadQuery(row?.id ?? "").queryKey,
      {
        thread: { ...(row as NonNullable<typeof row>), unread: false },
      } as ThreadDetail,
      { updatedAt: 3000 }
    );
    expect(freshestRow(client, row?.id ?? "")?.unread).toBe(false);
  });
});
