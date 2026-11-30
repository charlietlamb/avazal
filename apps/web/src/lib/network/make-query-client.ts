import {
  MutationCache,
  notifyManager,
  QueryCache,
  QueryClient,
  type QueryKey,
} from "@tanstack/react-query";
import { type AppError, toAppError } from "@/errors/app-error";
import type { ErrorToast } from "@/errors/error-copy";
import {
  handledInline,
  isTimedOut,
  makeQueryToastLedger,
  shouldRetryQuery,
} from "@/errors/error-policy";
import { shareDeep } from "@/lib/equal-deep";
import { isOffline, makeReconnectWatch } from "@/lib/network/reconnect-watch";

const HEALTH_PATH = "/v1/health";

notifyManager.setScheduler(queueMicrotask);

export interface QueryErrorRule {
  readonly featureOff?: (client: QueryClient) => boolean;
  readonly notFound?: (queryKey: QueryKey, client: QueryClient) => boolean;
  readonly unconfirmed?: (error: unknown) => string | null;
}

export interface QueryErrorToasts {
  readonly appError: (error: AppError, retry: () => void) => void;
  readonly present: (toast: ErrorToast) => void;
}

const unconfirmedBy = (rules: readonly QueryErrorRule[], error: unknown) => {
  for (const rule of rules) {
    const reason = rule.unconfirmed?.(error) ?? null;
    if (reason !== null) {
      return reason;
    }
  }
  return null;
};

export const makeQueryClient = ({
  rules,
  toasts,
}: {
  readonly rules: readonly QueryErrorRule[];
  readonly toasts: QueryErrorToasts;
}): QueryClient => {
  const ledger = makeQueryToastLedger();

  const reconnect = makeReconnectWatch({
    probe: () =>
      fetch(HEALTH_PATH, { cache: "no-store" }).then((response) => response.ok),
    onReconnect: () => {
      client
        .refetchQueries({
          type: "active",
          predicate: (query) =>
            query.state.status === "error" &&
            isOffline(toAppError(query.state.error)._tag) &&
            !isTimedOut(query.state.error),
        })
        .catch(() => undefined);
    },
    schedule: (run, ms) => {
      setTimeout(run, ms);
    },
  });

  const client: QueryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: (failures, error) =>
          !isTimedOut(error) && shouldRetryQuery(failures, toAppError(error)),
        structuralSharing: shareDeep,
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
          rules.some((rule) => rule.notFound?.(query.queryKey, client))
        ) {
          return;
        }
        if (
          appError._tag === "FeatureOff" &&
          rules.some((rule) => rule.featureOff?.(client))
        ) {
          return;
        }
        if (!ledger.failed(query.queryHash, appError)) {
          return;
        }
        toasts.appError(appError, () =>
          client.refetchQueries({ queryKey: query.queryKey, exact: true })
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
        const unconfirmed = unconfirmedBy(rules, error);
        if (unconfirmed !== null) {
          toasts.present({
            action: null,
            description: null,
            details: null,
            id: `unconfirmed:${unconfirmed}`,
            title: unconfirmed,
          });
          return;
        }
        toasts.appError(appError, () => {
          mutation.execute(variables).catch(() => undefined);
        });
      },
    }),
  });
  return client;
};
