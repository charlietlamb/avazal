import { showFailureToast } from "@avazal/ui/components/toast/show-failure-toast";
import { showSuccessToast } from "@avazal/ui/components/toast/show-success-toast";
import {
  type DataTag,
  type MutationKey,
  type QueryKey,
  type UseMutationOptions,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";

type SaveCopy<TVariables> = string | ((variables: TVariables) => string);

interface OptimisticCache<TVariables, TCache> {
  readonly apply: (current: TCache, variables: TVariables) => TCache;
  readonly onRollback?: (previous: TCache) => void;
  readonly queryKey: DataTag<QueryKey, TCache, Error>;
}

export interface SettingsSave<TData, TVariables, TCache> {
  readonly cache?: OptimisticCache<TVariables, TCache>;
  readonly failed: SaveCopy<TVariables>;
  readonly mutation: UseMutationOptions<TData, Error, TVariables> & {
    readonly mutationKey: MutationKey;
  };
  readonly refresh: readonly QueryKey[];
  readonly saved: SaveCopy<TVariables>;
}

const copyFor = <TVariables>(
  copy: SaveCopy<TVariables>,
  variables: TVariables
) => (typeof copy === "string" ? copy : copy(variables));

export function useSettingsSave<TData, TVariables, TCache>({
  cache,
  failed,
  mutation,
  refresh,
  saved,
}: SettingsSave<TData, TVariables, TCache>) {
  const queryClient = useQueryClient();
  const id = `settings:${mutation.mutationKey.join(":")}`;
  return useMutation({
    ...mutation,
    scope: { id },
    onMutate: async (variables) => {
      if (cache === undefined) {
        return { previous: undefined };
      }
      await queryClient.cancelQueries({ queryKey: cache.queryKey });
      const previous = queryClient.getQueryData(cache.queryKey);
      if (previous !== undefined) {
        queryClient.setQueryData(
          cache.queryKey,
          cache.apply(previous, variables)
        );
      }
      return { previous };
    },
    onError: (_error, variables, snapshot) => {
      const previous = snapshot?.previous;
      if (cache !== undefined && previous !== undefined) {
        queryClient.setQueryData(cache.queryKey, previous);
        cache.onRollback?.(previous);
      }
      showFailureToast({ id, title: copyFor(failed, variables) });
    },
    onSuccess: (_data, variables) =>
      showSuccessToast({ id, title: copyFor(saved, variables) }),
    onSettled: () =>
      Promise.all(
        refresh.map((queryKey) => queryClient.invalidateQueries({ queryKey }))
      ),
  });
}
