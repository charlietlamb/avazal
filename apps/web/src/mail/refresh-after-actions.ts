import type { QueryClient } from "@tanstack/react-query";
import { refreshMail, THREAD_ACTION_KEY } from "@/mail/mail-queries";

const acting = (queryClient: QueryClient) =>
  queryClient.isMutating({ mutationKey: THREAD_ACTION_KEY }) > 0;

/* A refetch mid-action would overwrite the optimistic rows, so a hint that
   lands then waits for the actions to settle instead of being dropped. */
export const mailRefresher = (queryClient: QueryClient) => {
  let waiting: (() => void) | null = null;
  const stopWaiting = () => {
    waiting?.();
    waiting = null;
  };
  const refresh = () => {
    if (!acting(queryClient)) {
      refreshMail(queryClient);
      return;
    }
    waiting ??= queryClient.getMutationCache().subscribe(() => {
      if (!acting(queryClient)) {
        stopWaiting();
        refreshMail(queryClient);
      }
    });
  };
  return { refresh, close: stopWaiting };
};
