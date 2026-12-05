import {
  type QueryClient,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { revealedSecretOptions } from "@/ledger/queries/source-queries";

export const revealSecret = (
  queryClient: QueryClient,
  { id, secret }: { readonly id: string; readonly secret: string }
) => queryClient.setQueryData(revealedSecretOptions(id).queryKey, secret);

export function useRevealedSecret(sourceId: string) {
  const queryClient = useQueryClient();
  const { data } = useQuery(revealedSecretOptions(sourceId));
  return {
    secret: data,
    dismiss: () =>
      queryClient.resetQueries({
        queryKey: revealedSecretOptions(sourceId).queryKey,
      }),
  };
}
