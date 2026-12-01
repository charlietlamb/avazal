import type { MutationKey, QueryClient, QueryKey } from "@tanstack/react-query";
import type { ErrorMeta } from "@/errors/error-policy";

export const snapshotOf = async <T>(
  queryClient: QueryClient,
  queryKey: QueryKey
) => {
  await queryClient.cancelQueries({ queryKey });
  return queryClient.getQueryData<T>(queryKey);
};

type Snapshot = readonly (readonly [QueryKey, unknown])[];

interface Optimistic<Vars, Result> {
  readonly failed?: (vars: Vars) => void;
  readonly latestWins?: MutationKey;
  readonly meta?: ErrorMeta;
  readonly patch: (vars: Vars) => void;
  readonly run: (vars: Vars) => Promise<Result>;
  readonly scope: (vars: Vars) => readonly QueryKey[];
  readonly settle?: (vars: Vars) => Promise<unknown>;
  readonly succeeded?: (result: Result, vars: Vars) => unknown;
}

export const optimisticMutation = <Vars, Result = unknown>(
  queryClient: QueryClient,
  {
    failed,
    latestWins,
    meta,
    patch,
    run,
    scope,
    settle,
    succeeded,
  }: Optimistic<Vars, Result>
) => {
  const isLatest = () =>
    latestWins === undefined ||
    queryClient.isMutating({ mutationKey: latestWins }) <= 1;
  const invalidate = (vars: Vars) =>
    Promise.all(
      scope(vars).map((queryKey) => queryClient.invalidateQueries({ queryKey }))
    );
  return {
    ...(latestWins === undefined ? {} : { mutationKey: latestWins }),
    ...(meta === undefined ? {} : { meta }),
    mutationFn: run,
    onMutate: async (vars: Vars): Promise<Snapshot> => {
      const keys = scope(vars);
      await Promise.all(
        keys.map((queryKey) => queryClient.cancelQueries({ queryKey }))
      );
      const snapshot = keys.flatMap((queryKey) =>
        queryClient.getQueriesData({ queryKey })
      );
      patch(vars);
      return snapshot;
    },
    onError: (_error: unknown, vars: Vars, snapshot: Snapshot | undefined) => {
      if (!isLatest()) {
        return;
      }
      for (const [queryKey, data] of snapshot ?? []) {
        queryClient.setQueryData(queryKey, data);
      }
      failed?.(vars);
    },
    onSettled: async (data: Result | undefined, error: unknown, vars: Vars) => {
      if (!isLatest()) {
        return;
      }
      await (settle ?? invalidate)(vars);
      if (error === null && succeeded !== undefined) {
        await succeeded(data as Result, vars);
      }
    },
  };
};
