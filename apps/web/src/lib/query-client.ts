import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { toAppError } from "@/errors/app-error";
import {
  handledInline,
  isTimedOut,
  makeQueryToastLedger,
  shouldRetryQuery,
} from "@/errors/error-policy";
import { toastAppError } from "@/errors/show-error-toast";

const ledger = makeQueryToastLedger();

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
      if (
        handledInline(query.meta, appError) ||
        !ledger.failed(query.queryHash, appError)
      ) {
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
      if (!handledInline(mutation.meta, appError)) {
        toastAppError(appError, () => {
          mutation.execute(variables).catch(() => undefined);
        });
      }
    },
  }),
});
