import type { DraftId, ThreadId } from "@avazal/schema/mail";
import { queryOptions, skipToken } from "@tanstack/react-query";
import { createFixtureClient } from "@/mail/fixture-client";
import { FIXTURE_NOW, fixtureState } from "@/mail/fixtures";
import type { MailClient } from "@/mail/mail-client";
import type { ViewId } from "@/mail/views";

export const mailClient: MailClient = createFixtureClient(
  fixtureState(),
  () => FIXTURE_NOW
);

export const mailKeys = {
  all: ["mail"] as const,
  view: (view: ViewId) => ["mail", "view", view] as const,
  thread: (threadId: ThreadId | null) => ["mail", "thread", threadId] as const,
  counts: ["mail", "counts"] as const,
  composeList: ["mail", "compose"] as const,
  compose: (draftId: DraftId) => ["mail", "compose", draftId] as const,
};

export const viewThreadsQuery = (view: ViewId) =>
  queryOptions({
    queryKey: mailKeys.view(view),
    queryFn: () => mailClient.listThreads(view),
  });

export const threadQuery = (threadId: ThreadId) =>
  queryOptions({
    queryKey: mailKeys.thread(threadId),
    queryFn: () => mailClient.getThread(threadId),
  });

export const openThreadQuery = (threadId: ThreadId | null) =>
  queryOptions({
    queryKey: mailKeys.thread(threadId),
    queryFn: threadId ? () => mailClient.getThread(threadId) : skipToken,
  });

export const countsQuery = queryOptions({
  queryKey: mailKeys.counts,
  queryFn: () => mailClient.counts(),
});

export const composeListQuery = queryOptions({
  queryKey: mailKeys.composeList,
  queryFn: () => mailClient.listCompose(),
});

export const composeQuery = (draftId: DraftId) =>
  queryOptions({
    queryKey: mailKeys.compose(draftId),
    queryFn: () => mailClient.getCompose(draftId),
  });
