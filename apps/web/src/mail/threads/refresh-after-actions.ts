import type { QueryClient } from "@tanstack/react-query";
import { refreshMail, THREAD_ACTION_KEY } from "@/mail/data/mail-queries";

const acting = (queryClient: QueryClient) =>
  queryClient.isMutating({ mutationKey: THREAD_ACTION_KEY }) > 0;

/* A refetch mid-action would overwrite the optimistic rows, so a hint that
   lands then waits for the actions to settle instead of being dropped, and
   only refetches what the settled actions did not already refresh. */
export const mailRefresher = (queryClient: QueryClient) => {
  let waiting: (() => void) | null = null;
  let since = 0;
  const stopWaiting = () => {
    waiting?.();
    waiting = null;
  };
  const refresh = (olderThan = Date.now()) => {
    since = olderThan;
    if (!acting(queryClient)) {
      refreshMail(queryClient, since);
      return;
    }
    waiting ??= queryClient.getMutationCache().subscribe(() => {
      if (!acting(queryClient)) {
        stopWaiting();
        refreshMail(queryClient, since);
      }
    });
  };
  return { refresh, close: stopWaiting };
};
