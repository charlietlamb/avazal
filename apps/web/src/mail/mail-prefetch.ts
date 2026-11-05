import type { QueryClient } from "@tanstack/react-query";
import { whenIdle } from "@/lib/when-idle";
import type { MailTarget } from "@/mail/mail-navigation";
import {
  composeListQuery,
  composeQuery,
  inboxQuery,
  scheduledQuery,
  threadQuery,
} from "@/mail/mail-queries";
import { type MailSearch, mailView } from "@/mail/mail-search";
import {
  isInFolder,
  isScheduledView,
  LISTED_VIEWS,
  type MailView,
} from "@/mail/mail-view";

const WARM_THREADS = 3;

const isView = (target: MailTarget): target is MailView =>
  ["tab", "label", "folder", "scheduled"].some((key) => key in target);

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

const warmAround = (queryClient: QueryClient, view: MailView) => {
  for (const other of LISTED_VIEWS) {
    prefetchView(queryClient, other);
  }
  const page = queryClient.getQueryData(inboxQuery(view).queryKey);
  for (const thread of page?.threads.slice(0, WARM_THREADS) ?? []) {
    prefetchTarget(queryClient, { thread: thread.id });
  }
};

export const preloadMail = (
  queryClient: QueryClient,
  search: MailSearch,
  { warm }: { readonly warm: boolean }
) => {
  const view = mailView(search);
  prefetchTarget(queryClient, { thread: search.thread });
  prefetchTarget(queryClient, { compose: search.compose });
  const shown = prefetchView(queryClient, view);
  if (warm) {
    shown.then(() => whenIdle(() => warmAround(queryClient, view)));
  }
};
