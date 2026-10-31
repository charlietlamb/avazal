import { permits } from "@avazal/schema/access/org-permissions";
import type { ImportMode } from "@avazal/schema/chat";
import type { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat-ids";
import type { ImportSettings } from "@avazal/schema/chat-import-settings";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { membersById } from "@/chat/chat-directory";
import { sidebarQuery, workspacesQuery } from "@/chat/chat-queries";
import { actOnConversation } from "@/chat/directory-api";
import { setChannelImport, setImportMode } from "@/chat/workspace-api";
import { isSyncing } from "@/chat/workspace-state";
import { desktop } from "@/lib/desktop";
import { organizationSettingsQuery } from "@/settings/settings-queries";
import {
  allConversationsQuery,
  importSettingsQuery,
  unjoinedChannelsQuery,
} from "@/settings/slack-import-queries";
import { channelRows } from "@/settings/slack-import-rows";

const SYNC_POLL_MS = 2000;

const importKeys = (workspaceId: ChatWorkspaceId | null) => [
  importSettingsQuery(workspaceId).queryKey,
  sidebarQuery(workspaceId).queryKey,
  allConversationsQuery(workspaceId).queryKey,
  unjoinedChannelsQuery(workspaceId).queryKey,
];

const refreshDesktopImport = () =>
  desktop?.invoke("refreshSlackImport", null).catch(() => undefined);

export function useSlackImport() {
  const queryClient = useQueryClient();
  const organization = useQuery(organizationSettingsQuery);
  const workspaces = useQuery(workspacesQuery);
  const slack = workspaces.data ?? [];
  const [picked, setPicked] = useState<ChatWorkspaceId | null>(null);
  const workspaceId = picked ?? slack[0]?.workspace.id ?? null;
  const manager =
    organization.data !== undefined &&
    permits(organization.data.role, { chatImport: ["manage"] });
  const connection = slack.find((entry) => entry.workspace.id === workspaceId);
  const syncing = connection !== undefined && isSyncing(connection);
  const whileSyncing = syncing ? SYNC_POLL_MS : undefined;
  const target = manager ? workspaceId : null;
  const settingsOptions = importSettingsQuery(target);
  const settings = useQuery({
    ...settingsOptions,
    refetchInterval: whileSyncing ?? settingsOptions.refetchInterval,
  });
  const sidebar = useQuery({
    ...allConversationsQuery(target),
    refetchInterval: whileSyncing,
  });
  const unjoined = useQuery({
    ...unjoinedChannelsQuery(target),
    refetchInterval: whileSyncing,
  });
  const key = importSettingsQuery(workspaceId).queryKey;

  const patch = (update: (current: ImportSettings) => ImportSettings) =>
    queryClient.setQueryData(key, (current) =>
      current === undefined ? current : update(current)
    );

  const settled = () =>
    Promise.all(
      importKeys(workspaceId).map((queryKey) =>
        queryClient.invalidateQueries({ queryKey })
      )
    );

  const wasSyncing = useRef(syncing);
  useEffect(() => {
    if (wasSyncing.current && !syncing) {
      for (const queryKey of importKeys(workspaceId)) {
        queryClient.invalidateQueries({ queryKey }).catch(() => undefined);
      }
    }
    wasSyncing.current = syncing;
  }, [syncing, workspaceId, queryClient]);

  const mode = useMutation({
    mutationFn: (next: ImportMode) =>
      workspaceId === null
        ? Promise.resolve()
        : setImportMode(workspaceId, next),
    onMutate: (next) => patch((current) => ({ ...current, mode: next })),
    onSuccess: (_, next) => {
      if (next === "all") {
        refreshDesktopImport();
      }
    },
    onSettled: settled,
  });

  const channel = useMutation({
    mutationFn: (input: {
      readonly conversationId: ConversationId;
      readonly enabled: boolean;
    }) =>
      workspaceId === null
        ? Promise.resolve()
        : setChannelImport(workspaceId, input.conversationId, input.enabled),
    onMutate: (input) =>
      patch((current) => ({
        ...current,
        conversations: current.conversations.map((row) =>
          row.conversationId === input.conversationId
            ? { ...row, enabled: input.enabled }
            : row
        ),
      })),
    onSuccess: (_, input) => {
      if (input.enabled) {
        refreshDesktopImport();
      }
    },
    onSettled: settled,
  });

  const join = useMutation({
    mutationFn: (conversationId: ConversationId) =>
      actOnConversation(conversationId, "join"),
    onSuccess: refreshDesktopImport,
    onSettled: settled,
  });

  const members = membersById(sidebar.data?.members ?? []);
  const conversations = new Map(
    (sidebar.data?.rows ?? []).map((row) => [
      row.conversation.id,
      row.conversation,
    ])
  );
  const rows = channelRows(
    settings.data?.conversations ?? [],
    conversations,
    unjoined.data?.channels ?? [],
    members
  );

  return {
    manager,
    organization,
    slack,
    workspaceId,
    pickWorkspace: setPicked,
    settings,
    ready: settings.data !== undefined && sidebar.data !== undefined,
    syncing,
    rows,
    setMode: mode.mutate,
    setChannel: channel.mutate,
    join: join.mutate,
    joining: join.isPending ? join.variables : null,
  };
}
