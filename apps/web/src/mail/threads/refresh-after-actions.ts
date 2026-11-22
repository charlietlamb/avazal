import type { QueryClient } from "@tanstack/react-query";
import {
  type MailScope,
  refreshMail,
  THREAD_ACTION_KEY,
  widenScope,
} from "@/mail/data/mail-queries";

const acting = (queryClient: QueryClient) =>
  queryClient.isMutating({ mutationKey: THREAD_ACTION_KEY }) > 0;

/* A refetch mid-action would overwrite the optimistic rows, so a change that
   lands then waits for the actions to settle instead of being dropped, and
   only refetches what the settled actions did not already refresh. */
export const mailRefresher = (queryClient: QueryClient) => {
  let waiting: (() => void) | null = null;
  let since = 0;
  let threads: MailScope = new Set();
  const stopWaiting = () => {
    waiting?.();
    waiting = null;
  };
  const flush = () => {
    refreshMail(queryClient, since, threads);
    since = 0;
    threads = new Set();
  };
  const refresh = (olderThan = Date.now(), scope: MailScope = "all") => {
    since = Math.max(since, olderThan);
    threads = widenScope(threads, scope);
    if (!acting(queryClient)) {
      flush();
      return;
    }
    waiting ??= queryClient.getMutationCache().subscribe(() => {
      if (!acting(queryClient)) {
        stopWaiting();
        flush();
      }
    });
  };
  return { refresh, close: stopWaiting };
};
