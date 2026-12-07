import { useSuspenseQuery } from "@tanstack/react-query";
import { useAccount } from "@/ledger/api/account-context";
import type { AuthSession } from "@/ledger/api/contract/auth";
import { useSettingsSave } from "@/ledger/features/settings/save/use-settings-save";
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
  const queryKey = sessionsOptions(account).queryKey;
  const revoke = useSettingsSave({
    mutation: revokeSessionMutation(account),
    cache: {
      queryKey,
      apply: (items, token) => items.filter((item) => item.token !== token),
    },
    refresh: [queryKey],
    saved: "Session signed out",
    failed: "Couldn’t sign out session",
  });
  const revokeOthers = useSettingsSave({
    mutation: revokeOtherSessionsMutation(account),
    cache: {
      queryKey,
      apply: (items) => items.filter((item) => item.id === current.session.id),
    },
    refresh: [queryKey],
    saved: "Other sessions signed out",
    failed: "Couldn’t sign out other sessions",
  });

  return {
    items: sessions,
    currentId: current.session.id,
    revoke: revoke.mutate,
    revokeOthers: () => revokeOthers.mutate(),
  };
}
