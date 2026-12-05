import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import type { Passkey } from "@/ledger/api/contract/auth";
import {
  addPasskeyMutation,
  deletePasskeyMutation,
  passkeysOptions,
} from "@/ledger/queries/auth-queries";

export interface Passkeys {
  readonly add: () => void;
  readonly adding: boolean;
  readonly items: readonly Passkey[];
  readonly remove: (id: string) => void;
}

export function usePasskeys(): Passkeys {
  const { data } = useSuspenseQuery(passkeysOptions());
  const queryClient = useQueryClient();
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: passkeysOptions().queryKey });
  const add = useMutation({ ...addPasskeyMutation(), onSuccess: refresh });
  const remove = useMutation({
    ...deletePasskeyMutation(),
    onSuccess: refresh,
  });

  return {
    items: data,
    add: () => add.mutate(),
    adding: add.isPending,
    remove: remove.mutate,
  };
}
