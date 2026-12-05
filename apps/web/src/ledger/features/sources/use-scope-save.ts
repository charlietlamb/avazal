import { showFailureToast } from "@avazal/ui/components/toast/show-failure-toast";
import { showSuccessToast } from "@avazal/ui/components/toast/show-success-toast";
import { plural } from "@avazal/ui/lib/text/plural";
import {
  type MutationKey,
  type QueryKey,
  type UseMutationOptions,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";

export function useScopeSave({
  mutation,
  refresh,
  unit,
  onSaved,
}: {
  readonly mutation: UseMutationOptions<void, Error, readonly string[]> & {
    readonly mutationKey: MutationKey;
  };
  readonly refresh: readonly QueryKey[];
  readonly unit: readonly [singular: string, many: string];
  readonly onSaved: () => void;
}) {
  const queryClient = useQueryClient();
  const id = `scope:${mutation.mutationKey.join(":")}`;
  return useMutation({
    ...mutation,
    onSuccess: async (_data, ids) => {
      await Promise.all(
        refresh.map((queryKey) => queryClient.invalidateQueries({ queryKey }))
      );
      showSuccessToast({
        id,
        title:
          ids.length === 0
            ? "Recording stopped"
            : `Recording ${plural(ids.length, ...unit)}`,
      });
      onSaved();
    },
    onError: () => showFailureToast({ id, title: "Couldn’t save. Try again." }),
  });
}
