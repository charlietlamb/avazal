import { mutationOptions, queryOptions } from "@tanstack/react-query";
import type { PendingInput } from "@/ledger/api/contract/pending-operations";
import { sample } from "@/ledger/api/ledger";

const authKeys = {
  session: ["ledger", "auth", "session"] as const,
  sessions: ["ledger", "auth", "sessions"] as const,
  passkeys: ["ledger", "auth", "passkeys"] as const,
};

export const authSessionOptions = () =>
  queryOptions({
    queryKey: authKeys.session,
    queryFn: () => sample("auth.getSession", {}),
  });

export const sessionsOptions = () =>
  queryOptions({
    queryKey: authKeys.sessions,
    queryFn: () => sample("auth.listSessions", {}),
  });

export const passkeysOptions = () =>
  queryOptions({
    queryKey: authKeys.passkeys,
    queryFn: () => sample("auth.passkey.listUserPasskeys", {}),
  });

export const updateUserMutation = () =>
  mutationOptions({
    mutationKey: [...authKeys.session, "update"],
    mutationFn: (input: PendingInput<"auth.updateUser">) =>
      sample("auth.updateUser", input),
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

export const revokeSessionMutation = () =>
  mutationOptions({
    mutationKey: [...authKeys.sessions, "revoke"],
    mutationFn: (token: string) => sample("auth.revokeSession", { token }),
  });

export const revokeOtherSessionsMutation = () =>
  mutationOptions({
    mutationKey: [...authKeys.sessions, "revoke-others"],
    mutationFn: () => sample("auth.revokeOtherSessions", {}),
  });
