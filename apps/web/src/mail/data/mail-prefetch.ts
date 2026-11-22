import type { QueryClient } from "@tanstack/react-query";
import { whenIdle } from "@/lib/when-idle";
import { primeMailFeed } from "@/mail/data/mail-feed";
import {
  composeListQuery,
  composeQuery,
  inboxQuery,
  scheduledQuery,
  threadQuery,
} from "@/mail/data/mail-queries";
import { type MailSearch, mailView } from "@/mail/data/mail-search";
import type { MailTarget } from "@/mail/state/mail-navigation";
import {
  isInFolder,
  isScheduledView,
  LISTED_VIEWS,
  type MailView,
} from "@/mail/state/mail-view";
import { warmThreads } from "@/mail/threads/thread-warmup";

const NEIGHBOURS_BEHIND = 2;
const NEIGHBOURS_AHEAD = 6;

const isView = (target: MailTarget): target is MailView =>
  ["tab", "folder", "scheduled"].some((key) => key in target);

const prefetchView = (queryClient: QueryClient, view: MailView) => {
  if (isScheduledView(view)) {
    return queryClient.prefetchQuery(scheduledQuery());
  }
  if (isInFolder(view, "drafts")) {
    queryClient.prefetchQuery(composeListQuery(true));
  }
  return queryClient.prefetchQuery(inboxQuery(view));
};

export const prefetchTarget = (
  queryClient: QueryClient,
  target: MailTarget
) => {
  if (isView(target)) {
    return prefetchView(queryClient, target);
  }
  if ("thread" in target && target.thread !== undefined) {
    return queryClient.prefetchQuery(threadQuery(target.thread));
  }
  if (
    "compose" in target &&
    target.compose !== undefined &&
    target.compose !== "new"
  ) {
    return queryClient.prefetchQuery(composeQuery(target.compose));
  }
};

const listedThreads = (queryClient: QueryClient, view: MailView) =>
  queryClient.getQueryData(inboxQuery(view).queryKey)?.threads ?? [];

const neighbours = (
  queryClient: QueryClient,
  view: MailView,
  threadId: string
) => {
  const threads = listedThreads(queryClient, view);
  const at = threads.findIndex((thread) => thread.id === threadId);
  return at === -1
    ? []
    : threads.slice(Math.max(0, at - NEIGHBOURS_BEHIND), at + NEIGHBOURS_AHEAD);
};

const warmList = (queryClient: QueryClient, view: MailView) =>
  warmThreads(
    queryClient,
    listedThreads(queryClient, view).map((thread) => thread.id)
  );

const warmAround = (queryClient: QueryClient, view: MailView) => {
  for (const other of LISTED_VIEWS) {
    prefetchView(queryClient, other);
  }
  return warmList(queryClient, view);
};

const ignore = () => undefined;

export const preloadMail = (
  queryClient: QueryClient,
  search: MailSearch,
  { cause }: { readonly cause: "enter" | "stay" | "preload" }
) => {
  const view = mailView(search);
  if (cause === "enter") {
    primeMailFeed();
  }
  prefetchTarget(queryClient, { thread: search.thread });
  prefetchTarget(queryClient, { compose: search.compose });
  const shown = prefetchView(queryClient, view);
  const { thread } = search;
  if (thread !== undefined) {
    shown
      .then(() =>
        warmThreads(
          queryClient,
          neighbours(queryClient, view, thread).map((row) => row.id)
        )
      )
      .catch(ignore);
  }
  /* Every list the reader lands on is warmed, not only the first, so its opens and images paint from cache. */
  if (cause !== "preload") {
    const warm = cause === "enter" ? warmAround : warmList;
    shown
      .then(() => whenIdle(() => warm(queryClient, view).catch(ignore)))
      .catch(ignore);
  }
};
