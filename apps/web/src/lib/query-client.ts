import {
  MutationCache,
  notifyManager,
  QueryCache,
  QueryClient,
} from "@tanstack/react-query";
import { isWorkspaceScopedKey } from "@/chat/chat-keys";
import { workspacesQuery } from "@/chat/chat-queries";
import { unconfirmedWrite } from "@/chat/composer/send-failure";
import { toAppError } from "@/errors/app-error";
import {
  handledInline,
  isTimedOut,
  makeQueryToastLedger,
  shouldRetryQuery,
} from "@/errors/error-policy";
import { presentToast, toastAppError } from "@/errors/show-error-toast";
import { isOffline, makeReconnectWatch } from "@/lib/reconnect-watch";

const HEALTH_PATH = "/v1/health";

notifyManager.setScheduler(queueMicrotask);

const ledger = makeQueryToastLedger();

const reconnect = makeReconnectWatch({
  probe: () =>
    fetch(HEALTH_PATH, { cache: "no-store" }).then((response) => response.ok),
  onReconnect: () => {
    queryClient
      .refetchQueries({
        type: "active",
        predicate: (query) =>
          query.state.status === "error" && !isTimedOut(query.state.error),
      })
      .catch(() => undefined);
  },
  schedule: (run, ms) => {
    setTimeout(run, ms);
  },
});

export const queryClient: QueryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failures, error) =>
        !isTimedOut(error) && shouldRetryQuery(failures, toAppError(error)),
    },
  },
  queryCache: new QueryCache({
    onError: (error, query) => {
      const appError = toAppError(error);
      if (isOffline(appError._tag) && !isTimedOut(error)) {
        reconnect.start();
      }
      if (handledInline(query.meta, appError)) {
        return;
      }
      if (
        appError._tag === "NotFound" &&
        isWorkspaceScopedKey(query.queryKey)
      ) {
        queryClient
          .invalidateQueries({ queryKey: workspacesQuery.queryKey })
          .catch(() => undefined);
        return;
      }
      if (!ledger.failed(query.queryHash, appError)) {
        return;
      }
      toastAppError(appError, () =>
        queryClient.refetchQueries({ queryKey: query.queryKey, exact: true })
      );
    },
    onSuccess: (_data, query) => ledger.succeeded(query.queryHash),
  }),
  mutationCache: new MutationCache({
    onError: (error, variables, _result, mutation) => {
      const appError = toAppError(error);
      if (handledInline(mutation.meta, appError)) {
        return;
      }
      const unconfirmed = unconfirmedWrite(error);
      if (unconfirmed !== null) {
        presentToast({
          action: null,
          description: null,
          details: null,
          id: `unconfirmed:${unconfirmed}`,
          title: unconfirmed,
        });
        return;
      }
      toastAppError(appError, () => {
        mutation.execute(variables).catch(() => undefined);
      });
    },
  }),
});
