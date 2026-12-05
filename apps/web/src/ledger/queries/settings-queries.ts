import { mutationOptions, queryOptions } from "@tanstack/react-query";
import type { AccountPort } from "@/ledger/api/contract/account";
import type { PendingInput } from "@/ledger/api/contract/pending-operations";
import type { WorkspaceView } from "@/ledger/api/contract/workspace";
import { ledger, sample } from "@/ledger/api/ledger";
import {
  composeSession,
  composeWorkspace,
} from "@/ledger/queries/compose-session";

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
    queryFn: async () => {
      const [settings, members] = await Promise.all([
        ledger("settings.get", {}),
        ledger("members.list", {}),
      ]);
      return composeSession(settings, members);
    },
    staleTime: Number.POSITIVE_INFINITY,
  });

export const workspaceOptions = (account: AccountPort) =>
  queryOptions({
    queryKey: settingsKeys.workspace,
    queryFn: async () => {
      const [settings, join] = await Promise.all([
        ledger("settings.get", {}),
        account.joinDomain(),
      ]);
      return composeWorkspace(settings, join);
    },
  });

export const membersOptions = () =>
  queryOptions({
    queryKey: settingsKeys.members,
    queryFn: () => ledger("members.list", {}),
  });

export const invitesOptions = (account: AccountPort) =>
  queryOptions({
    queryKey: settingsKeys.invites,
    queryFn: () => account.invitations(),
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

export const updateWorkspaceMutation = (
  account: AccountPort,
  workspace: WorkspaceView
) =>
  mutationOptions({
    mutationKey: [...settingsKeys.workspace, "update"],
    mutationFn: async (input: {
      readonly joinByDomain: boolean;
      readonly name: string;
    }) => {
      if (input.name !== workspace.name) {
        await account.renameWorkspace(input.name);
      }
      if (input.joinByDomain !== workspace.join.enabled) {
        await account.setJoinByDomain(input.joinByDomain);
      }
    },
  });

export const updateMemberMutation = (account: AccountPort) =>
  mutationOptions({
    mutationKey: [...settingsKeys.members, "update"],
    mutationFn: account.changeRole,
  });

export const inviteMemberMutation = (account: AccountPort) =>
  mutationOptions({
    mutationKey: [...settingsKeys.invites, "create"],
    mutationFn: account.inviteMember,
  });

export const cancelInvitationMutation = (account: AccountPort) =>
  mutationOptions({
    mutationKey: [...settingsKeys.invites, "cancel"],
    mutationFn: account.cancelInvitation,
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
