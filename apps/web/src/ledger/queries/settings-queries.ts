import { mutationOptions, queryOptions } from "@tanstack/react-query";
import type { InputOf } from "@/ledger/api/contract/operations";
import { ledger } from "@/ledger/api/ledger";

const settingsKeys = {
  session: ["ledger", "session"] as const,
  workspace: ["ledger", "workspace"] as const,
  members: ["ledger", "members"] as const,
  invites: ["ledger", "invites"] as const,
  keys: ["ledger", "keys"] as const,
  apps: ["ledger", "apps"] as const,
  usage: ["ledger", "usage"] as const,
};

export const sessionOptions = () =>
  queryOptions({
    queryKey: settingsKeys.session,
    queryFn: () => ledger("session.get", {}),
    staleTime: Number.POSITIVE_INFINITY,
  });

export const workspaceOptions = () =>
  queryOptions({
    queryKey: settingsKeys.workspace,
    queryFn: () => ledger("workspace.get", {}),
  });

export const membersOptions = () =>
  queryOptions({
    queryKey: settingsKeys.members,
    queryFn: () => ledger("members.list", {}),
  });

export const invitesOptions = () =>
  queryOptions({
    queryKey: settingsKeys.invites,
    queryFn: () => ledger("invites.list", {}),
  });

export const keysOptions = () =>
  queryOptions({
    queryKey: settingsKeys.keys,
    queryFn: () => ledger("keys.list", {}),
  });

export const appsOptions = () =>
  queryOptions({
    queryKey: settingsKeys.apps,
    queryFn: () => ledger("apps.list", {}),
  });

export const usageOptions = () =>
  queryOptions({
    queryKey: settingsKeys.usage,
    queryFn: () => ledger("usage.get", {}),
  });

export const updateWorkspaceMutation = () =>
  mutationOptions({
    mutationKey: [...settingsKeys.workspace, "update"],
    mutationFn: (input: InputOf<"workspace.update">) =>
      ledger("workspace.update", input),
  });

export const updateMemberMutation = () =>
  mutationOptions({
    mutationKey: [...settingsKeys.members, "update"],
    mutationFn: (input: InputOf<"members.update">) =>
      ledger("members.update", input),
  });

export const inviteMemberMutation = () =>
  mutationOptions({
    mutationKey: [...settingsKeys.invites, "create"],
    mutationFn: (input: InputOf<"members.invite">) =>
      ledger("members.invite", input),
  });

export const createKeyMutation = () =>
  mutationOptions({
    mutationKey: [...settingsKeys.keys, "create"],
    mutationFn: (input: InputOf<"keys.create">) => ledger("keys.create", input),
  });

export const revokeKeyMutation = () =>
  mutationOptions({
    mutationKey: [...settingsKeys.keys, "revoke"],
    mutationFn: (id: string) => ledger("keys.revoke", { id }),
  });
