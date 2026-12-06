import { toast } from "@avazal/ui/components/toast/show-toast";
import {
  type MutationKey,
  type QueryKey,
  type UseMutationOptions,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { type OptimisticCache, optimistic } from "@/ledger/queries/optimistic";

type SaveCopy<TVariables> = string | ((variables: TVariables) => string);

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
  const { onMutate, rollback } = optimistic(queryClient, cache);
  return useMutation({
    ...mutation,
    scope: { id },
    onMutate,
    onError: (_error, variables, snapshot) => {
      rollback(snapshot);
      toast.error({ id, title: copyFor(failed, variables) });
    },
    onSuccess: (_data, variables) =>
      toast.success({ id, title: copyFor(saved, variables) }),
    onSettled: () =>
      Promise.all(
        refresh.map((queryKey) => queryClient.invalidateQueries({ queryKey }))
      ),
  });
}
