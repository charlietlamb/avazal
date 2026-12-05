import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { useAccount } from "@/ledger/api/account-context";
import type { AuthSession } from "@/ledger/api/contract/auth";
import {
  authSessionOptions,
  revokeOtherSessionsMutation,
  revokeSessionMutation,
  sessionsOptions,
} from "@/ledger/queries/auth-queries";

export interface Sessions {
  readonly currentId: string;
  readonly items: readonly AuthSession[];
  readonly revoke: (token: string) => void;
  readonly revokeOthers: () => void;
}

export function useSessions(): Sessions {
  const account = useAccount();
  const { data: sessions } = useSuspenseQuery(sessionsOptions(account));
  const { data: current } = useSuspenseQuery(authSessionOptions(account));
  const queryClient = useQueryClient();
  const refresh = () =>
    queryClient.invalidateQueries({
      queryKey: sessionsOptions(account).queryKey,
    });
  const revoke = useMutation({
    ...revokeSessionMutation(account),
    onSuccess: refresh,
  });
  const revokeOthers = useMutation({
    ...revokeOtherSessionsMutation(account),
    onSuccess: refresh,
  });

  return {
    items: sessions,
    currentId: current.session.id,
    revoke: revoke.mutate,
    revokeOthers: () => revokeOthers.mutate(),
  };
}
