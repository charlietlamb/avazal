import {
  Draft,
  type DraftId,
  Thread,
  type ThreadId,
} from "@avazal/schema/mail";
import { queryOptions, skipToken } from "@tanstack/react-query";
import { Schema } from "effect";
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

const wire = <A, I>(schema: Schema.Schema<A, I>) => {
  const encode = Schema.encodeSync(schema);
  const decode = Schema.decodeSync(schema);
  return {
    fetch: (load: () => Promise<A>) => async (): Promise<I> =>
      encode(await load()),
    select: (data: I): A => decode(data),
  };
};

const threadList = wire(Schema.Array(Thread));
const maybeThread = wire(Schema.NullOr(Thread));
const draftList = wire(Schema.Array(Draft));
const maybeDraft = wire(Schema.NullOr(Draft));

export const viewThreadsQuery = (view: ViewId) =>
  queryOptions({
    queryKey: mailKeys.view(view),
    queryFn: threadList.fetch(() => mailClient.listThreads(view)),
    select: threadList.select,
  });

export const threadQuery = (threadId: ThreadId) =>
  queryOptions({
    queryKey: mailKeys.thread(threadId),
    queryFn: maybeThread.fetch(() => mailClient.getThread(threadId)),
    select: maybeThread.select,
  });

export const openThreadQuery = (threadId: ThreadId | null) =>
  queryOptions({
    queryKey: mailKeys.thread(threadId),
    queryFn: threadId
      ? maybeThread.fetch(() => mailClient.getThread(threadId))
      : skipToken,
    select: maybeThread.select,
  });

export const countsQuery = queryOptions({
  queryKey: mailKeys.counts,
  queryFn: () => mailClient.counts(),
});

export const composeListQuery = queryOptions({
  queryKey: mailKeys.composeList,
  queryFn: draftList.fetch(() => mailClient.listCompose()),
  select: draftList.select,
});

export const composeQuery = (draftId: DraftId) =>
  queryOptions({
    queryKey: mailKeys.compose(draftId),
    queryFn: maybeDraft.fetch(() => mailClient.getCompose(draftId)),
    select: maybeDraft.select,
  });
