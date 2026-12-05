import { toast } from "@avazal/ui/components/toast/show-toast";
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
      toast.success({
        id,
        title:
          ids.length === 0
            ? "Recording stopped"
            : `Recording ${plural(ids.length, ...unit)}`,
      });
      onSaved();
    },
    onError: () => toast.error({ id, title: "Couldn’t save. Try again." }),
  });
}
