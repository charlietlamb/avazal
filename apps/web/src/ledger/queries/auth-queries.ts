import { mutationOptions, queryOptions } from "@tanstack/react-query";
import type { AccountPort } from "@/ledger/api/contract/account";
import { sample } from "@/ledger/api/ledger";

const authKeys = {
  session: ["ledger", "auth", "session"] as const,
  sessions: ["ledger", "auth", "sessions"] as const,
  passkeys: ["ledger", "auth", "passkeys"] as const,
};

export const authSessionOptions = (account: AccountPort) =>
  queryOptions({
    queryKey: authKeys.session,
    queryFn: () => account.currentSession(),
  });

export const sessionsOptions = (account: AccountPort) =>
  queryOptions({
    queryKey: authKeys.sessions,
    queryFn: () => account.sessions(),
  });

export const passkeysOptions = () =>
  queryOptions({
    queryKey: authKeys.passkeys,
    queryFn: () => sample("auth.passkey.listUserPasskeys", {}),
  });

export const updateUserMutation = (account: AccountPort) =>
  mutationOptions({
    mutationKey: [...authKeys.session, "update"],
    mutationFn: account.renameUser,
  });

export const addPasskeyMutation = () =>
  mutationOptions({
    mutationKey: [...authKeys.passkeys, "add"],
    mutationFn: () => sample("auth.passkey.addPasskey", {}),
  });

export const deletePasskeyMutation = () =>
  mutationOptions({
    mutationKey: [...authKeys.passkeys, "delete"],
    mutationFn: (id: string) => sample("auth.passkey.deletePasskey", { id }),
  });

export const revokeSessionMutation = (account: AccountPort) =>
  mutationOptions({
    mutationKey: [...authKeys.sessions, "revoke"],
    mutationFn: account.revokeSession,
  });

export const revokeOtherSessionsMutation = (account: AccountPort) =>
  mutationOptions({
    mutationKey: [...authKeys.sessions, "revoke-others"],
    mutationFn: account.revokeOtherSessions,
  });
