import { mutationOptions, queryOptions } from "@tanstack/react-query";
import type { PendingInput } from "@/ledger/api/contract/pending-operations";
import { ledger, sample } from "@/ledger/api/ledger";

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
    queryFn: () => sample("session.get", {}),
    staleTime: Number.POSITIVE_INFINITY,
  });

export const workspaceOptions = () =>
  queryOptions({
    queryKey: settingsKeys.workspace,
    queryFn: () => sample("workspace.get", {}),
  });

export const membersOptions = () =>
  queryOptions({
    queryKey: settingsKeys.members,
    queryFn: () => ledger("members.list", {}),
  });

export const invitesOptions = () =>
  queryOptions({
    queryKey: settingsKeys.invites,
    queryFn: () => sample("invites.list", {}),
  });

export const keysOptions = () =>
  queryOptions({
    queryKey: settingsKeys.keys,
    queryFn: () => sample("keys.list", {}),
  });

export const appsOptions = () =>
  queryOptions({
    queryKey: settingsKeys.apps,
    queryFn: () => sample("apps.list", {}),
  });

export const usageOptions = () =>
  queryOptions({
    queryKey: settingsKeys.usage,
    queryFn: () => sample("usage.get", {}),
  });

export const updateWorkspaceMutation = () =>
  mutationOptions({
    mutationKey: [...settingsKeys.workspace, "update"],
    mutationFn: (input: PendingInput<"workspace.update">) =>
      sample("workspace.update", input),
  });

export const updateMemberMutation = () =>
  mutationOptions({
    mutationKey: [...settingsKeys.members, "update"],
    mutationFn: (input: PendingInput<"members.update">) =>
      sample("members.update", input),
  });

export const inviteMemberMutation = () =>
  mutationOptions({
    mutationKey: [...settingsKeys.invites, "create"],
    mutationFn: (input: PendingInput<"members.invite">) =>
      sample("members.invite", input),
  });

export const createKeyMutation = () =>
  mutationOptions({
    mutationKey: [...settingsKeys.keys, "create"],
    mutationFn: (input: PendingInput<"keys.create">) =>
      sample("keys.create", input),
  });

export const revokeKeyMutation = () =>
  mutationOptions({
    mutationKey: [...settingsKeys.keys, "revoke"],
    mutationFn: (id: string) => sample("keys.revoke", { id }),
  });
