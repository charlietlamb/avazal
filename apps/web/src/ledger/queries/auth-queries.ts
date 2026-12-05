import { mutationOptions, queryOptions } from "@tanstack/react-query";
import type { InputOf } from "@/ledger/api/contract/operations";
import { ledger } from "@/ledger/api/ledger";

const authKeys = {
  session: ["ledger", "auth", "session"] as const,
  sessions: ["ledger", "auth", "sessions"] as const,
  passkeys: ["ledger", "auth", "passkeys"] as const,
};

export const authSessionOptions = () =>
  queryOptions({
    queryKey: authKeys.session,
    queryFn: () => ledger("auth.getSession", {}),
  });

export const sessionsOptions = () =>
  queryOptions({
    queryKey: authKeys.sessions,
    queryFn: () => ledger("auth.listSessions", {}),
  });

export const passkeysOptions = () =>
  queryOptions({
    queryKey: authKeys.passkeys,
    queryFn: () => ledger("auth.passkey.listUserPasskeys", {}),
  });

export const updateUserMutation = () =>
  mutationOptions({
    mutationKey: [...authKeys.session, "update"],
    mutationFn: (input: InputOf<"auth.updateUser">) =>
      ledger("auth.updateUser", input),
  });

export const addPasskeyMutation = () =>
  mutationOptions({
    mutationKey: [...authKeys.passkeys, "add"],
    mutationFn: () => ledger("auth.passkey.addPasskey", {}),
  });

export const deletePasskeyMutation = () =>
  mutationOptions({
    mutationKey: [...authKeys.passkeys, "delete"],
    mutationFn: (id: string) => ledger("auth.passkey.deletePasskey", { id }),
  });

export const revokeSessionMutation = () =>
  mutationOptions({
    mutationKey: [...authKeys.sessions, "revoke"],
    mutationFn: (token: string) => ledger("auth.revokeSession", { token }),
  });

export const revokeOtherSessionsMutation = () =>
  mutationOptions({
    mutationKey: [...authKeys.sessions, "revoke-others"],
    mutationFn: () => ledger("auth.revokeOtherSessions", {}),
  });
