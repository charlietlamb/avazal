import { toast } from "@avazal/ui/components/toast/show-toast";
import { plural } from "@avazal/ui/lib/text/plural";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { sourceKeys } from "@/ledger/queries/source-queries";
import {
  setTargetsMutation,
  targetKeys,
} from "@/ledger/queries/target-queries";

export function useScopeSave({
  sourceId,
  unit,
  onSaved,
  organization = false,
}: {
  readonly sourceId: string;
  readonly unit: readonly [singular: string, many: string];
  readonly onSaved: () => void;
  readonly organization?: boolean;
}) {
  const queryClient = useQueryClient();
  const mutation = setTargetsMutation(sourceId, organization);
  const id = `scope:${sourceId}`;
  return useMutation({
    ...mutation,
    onSuccess: async (_data, ids) => {
      await Promise.all(
        [
          targetKeys.source(sourceId),
          sourceKeys.detail(sourceId),
          sourceKeys.list(),
        ].map((queryKey) => queryClient.invalidateQueries({ queryKey }))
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
