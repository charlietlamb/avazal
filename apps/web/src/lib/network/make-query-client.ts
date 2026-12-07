import { backoffDelay } from "@avazal/schema/http/backoff";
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
  isAborted,
  isTimedOut,
  isUnreachable,
  makeQueryToastLedger,
  shouldRetryQuery,
} from "@/errors/error-policy";
import { isPermanent, toastsOwnError } from "@/ledger/api/ledger-error";
import { shareDeep } from "@/lib/equal-deep";
import {
  type Connectivity,
  connectivity as sharedConnectivity,
} from "@/lib/network/connectivity";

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
  connectivity = sharedConnectivity,
  rules,
  toasts,
}: {
  readonly connectivity?: Pick<Connectivity, "failed" | "status" | "subscribe">;
  readonly rules: readonly QueryErrorRule[];
  readonly toasts: QueryErrorToasts;
}): QueryClient => {
  const ledger = makeQueryToastLedger();
  const down = () => {
    const status = connectivity.status();
    return status === "unreachable" || status === "offline";
  };

  const client: QueryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: (failures, error) =>
          !(
            isTimedOut(error) ||
            isAborted(error) ||
            isPermanent(error) ||
            down()
          ) && shouldRetryQuery(failures, toAppError(error)),
        retryDelay: (failures) => backoffDelay(failures),
        structuralSharing: shareDeep,
      },
    },
    queryCache: new QueryCache({
      onError: (error, query) => {
        const appError = toAppError(error);
        if (isUnreachable(appError) && !isTimedOut(error)) {
          connectivity.failed();
        }
        if (
          isAborted(error) ||
          isUnreachable(appError) ||
          handledInline(query.meta, appError)
        ) {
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
        if (
          isAborted(error) ||
          handledInline(mutation.meta, appError) ||
          toastsOwnError(mutation)
        ) {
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

  let previous = connectivity.status();
  connectivity.subscribe(() => {
    const status = connectivity.status();
    if (status === "online" && previous !== "online") {
      client
        .refetchQueries({
          type: "active",
          predicate: (query) =>
            query.state.status === "error" &&
            isUnreachable(toAppError(query.state.error)) &&
            !isTimedOut(query.state.error),
        })
        .catch(() => undefined);
    }
    previous = status;
  });
  return client;
};
