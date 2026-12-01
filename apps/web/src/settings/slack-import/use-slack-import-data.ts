import { permits } from "@avazal/schema/access/org-permissions";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { workspacesQuery } from "@/chat/data/chat-queries";
import { membersById } from "@/chat/directory/chat-directory";
import { isSyncing } from "@/chat/workspace/workspace-state";
import { POLL } from "@/data/policy";
import { organizationSettingsQuery } from "@/settings/api/settings-queries";
import { settleImport } from "@/settings/slack-import/slack-import-mutations";
import {
  allConversationsQuery,
  importSettingsQuery,
  unjoinedChannelsQuery,
} from "@/settings/slack-import/slack-import-queries";
import { channelRows } from "@/settings/slack-import/slack-import-rows";

export function useSlackImportData() {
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
  const whileSyncing = syncing ? POLL.syncing : undefined;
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

  const wasSyncing = useRef(syncing);
  useEffect(() => {
    if (wasSyncing.current && !syncing) {
      settleImport(queryClient, workspaceId).catch(() => undefined);
    }
    wasSyncing.current = syncing;
  }, [syncing, workspaceId, queryClient]);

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
  };
}
