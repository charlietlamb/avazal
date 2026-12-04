import { mutationOptions, queryOptions } from "@tanstack/react-query";
import type { InputOf } from "@/api/contract/operations";
import { ledger } from "@/api/ledger";

const authKeys = {
  session: ["auth", "session"] as const,
  sessions: ["auth", "sessions"] as const,
  passkeys: ["auth", "passkeys"] as const,
  invitations: ["auth", "invitations"] as const,
  joinable: ["auth", "joinable"] as const,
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

export const invitationsOptions = () =>
  queryOptions({
    queryKey: authKeys.invitations,
    queryFn: () => ledger("auth.organization.listUserInvitations", {}),
  });

export const invitationOptions = (id: string) =>
  queryOptions({
    queryKey: [...authKeys.invitations, id],
    queryFn: () => ledger("auth.organization.getInvitation", { id }),
  });

export const joinableOptions = () =>
  queryOptions({
    queryKey: authKeys.joinable,
    queryFn: () => ledger("workspaces.joinable", {}),
  });

export const googleSignInMutation = () =>
  mutationOptions({
    mutationKey: ["auth", "google"],
    mutationFn: (callbackURL: string) =>
      ledger("auth.signIn.social", { provider: "google", callbackURL }),
  });

export const magicLinkMutation = () =>
  mutationOptions({
    mutationKey: ["auth", "magic-link"],
    mutationFn: (input: InputOf<"auth.signIn.magicLink">) =>
      ledger("auth.signIn.magicLink", input),
  });

export const signOutMutation = () =>
  mutationOptions({
    mutationKey: ["auth", "sign-out"],
    mutationFn: () => ledger("auth.signOut", {}),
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

export const createOrganizationMutation = () =>
  mutationOptions({
    mutationKey: ["auth", "organization", "create"],
    mutationFn: (input: InputOf<"auth.organization.create">) =>
      ledger("auth.organization.create", input),
  });

export const acceptInvitationMutation = () =>
  mutationOptions({
    mutationKey: [...authKeys.invitations, "accept"],
    mutationFn: (invitationId: string) =>
      ledger("auth.organization.acceptInvitation", { invitationId }),
  });

export const joinWorkspaceMutation = () =>
  mutationOptions({
    mutationKey: [...authKeys.joinable, "join"],
    mutationFn: (id: string) => ledger("workspaces.join", { id }),
  });
