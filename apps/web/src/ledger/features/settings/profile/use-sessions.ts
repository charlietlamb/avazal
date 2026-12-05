import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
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
  const { data: sessions } = useSuspenseQuery(sessionsOptions());
  const { data: current } = useSuspenseQuery(authSessionOptions());
  const queryClient = useQueryClient();
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: sessionsOptions().queryKey });
  const revoke = useMutation({
    ...revokeSessionMutation(),
    onSuccess: refresh,
  });
  const revokeOthers = useMutation({
    ...revokeOtherSessionsMutation(),
    onSuccess: refresh,
  });

  return {
    items: sessions,
    currentId: current.session.id,
    revoke: revoke.mutate,
    revokeOthers: () => revokeOthers.mutate(),
  };
}
