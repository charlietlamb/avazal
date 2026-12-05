import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import {
  createSourceMutation,
  sourceKeys,
} from "@/ledger/queries/source-queries";

export function useCreateSource() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    ...createSourceMutation(),
    onSuccess: async (source) => {
      await queryClient.invalidateQueries({ queryKey: sourceKeys.list() });
      await navigate({
        to: "/sources/$sourceId",
        params: { sourceId: source.id },
      });
    },
  });
}
