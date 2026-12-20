import type { ImportMode } from "@avazal/schema/chat/chat";
import type { ImportSettings } from "@avazal/schema/chat/connections/import-settings";
import type { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat/ids";
import type { QueryClient } from "@tanstack/react-query";
import { setChannelImport, setImportMode } from "@/chat/api/workspace-api";
import { chatKeys } from "@/chat/data/chat-keys";
import { sidebarQuery } from "@/chat/data/chat-queries";
import { optimisticMutation } from "@/data/mutate";
import {
  allConversationsQuery,
  importSettingsQuery,
  unjoinedChannelsQuery,
} from "@/settings/slack-import/slack-import-queries";

export interface ChannelImportInput {
  readonly conversationId: ConversationId;
  readonly enabled: boolean;
}

const importKeys = (workspaceId: ChatWorkspaceId | null) => [
  importSettingsQuery(workspaceId).queryKey,
  sidebarQuery(workspaceId).queryKey,
  allConversationsQuery(workspaceId).queryKey,
  unjoinedChannelsQuery(workspaceId).queryKey,
];

export const settleImport = (
  queryClient: QueryClient,
  workspaceId: ChatWorkspaceId | null
) =>
  Promise.all(
    importKeys(workspaceId).map((queryKey) =>
      queryClient.invalidateQueries({ queryKey })
    )
  );

const importWriteKey = (workspaceId: ChatWorkspaceId | null) => [
  ...importSettingsQuery(workspaceId).queryKey,
  "write",
];

const importSettingsMutation = <Vars>(
  queryClient: QueryClient,
  workspaceId: ChatWorkspaceId | null,
  write: (workspaceId: ChatWorkspaceId, vars: Vars) => Promise<unknown>,
  update: (current: ImportSettings, vars: Vars) => ImportSettings
) =>
  optimisticMutation<Vars>(queryClient, {
    latestWins: importWriteKey(workspaceId),
    run: (vars) =>
      workspaceId === null ? Promise.resolve() : write(workspaceId, vars),
    scope: () => importKeys(workspaceId),
    succeeded: () =>
      queryClient.invalidateQueries({ queryKey: chatKeys.workspaces }),
    patch: (vars) =>
      queryClient.setQueryData(
        importSettingsQuery(workspaceId).queryKey,
        (current) => (current === undefined ? current : update(current, vars))
      ),
  });

export const importModeMutation = (
  queryClient: QueryClient,
  workspaceId: ChatWorkspaceId | null,
  write: (
    workspaceId: ChatWorkspaceId,
    mode: ImportMode
  ) => Promise<unknown> = setImportMode
) =>
  importSettingsMutation<ImportMode>(
    queryClient,
    workspaceId,
    write,
    (current, mode) => ({ ...current, mode })
  );

export const channelImportMutation = (
  queryClient: QueryClient,
  workspaceId: ChatWorkspaceId | null,
  write: (
    workspaceId: ChatWorkspaceId,
    input: ChannelImportInput
  ) => Promise<unknown> = (id, input) =>
    setChannelImport(id, input.conversationId, input.enabled)
) =>
  importSettingsMutation<ChannelImportInput>(
    queryClient,
    workspaceId,
    write,
    (current, input) => ({
      ...current,
      conversations: current.conversations.map((row) =>
        row.conversationId === input.conversationId
          ? { ...row, enabled: input.enabled }
          : row
      ),
    })
  );
