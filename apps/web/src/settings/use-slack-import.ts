import { permits } from "@avazal/schema/access/org-permissions";
import type { ImportMode } from "@avazal/schema/chat";
import type { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat-ids";
import type {
  ChannelImport,
  ImportSettings,
} from "@avazal/schema/chat-import-settings";
import {
  queryOptions,
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useState } from "react";
import { fetchSidebar } from "@/chat/chat-api";
import { conversationTitle, membersById } from "@/chat/chat-directory";
import { sidebarQuery, workspacesQuery } from "@/chat/chat-queries";
import {
  fetchImportSettings,
  setChannelImport,
  setImportMode,
} from "@/chat/workspace-api";
import { desktop } from "@/lib/desktop";
import { organizationSettingsQuery } from "@/settings/settings-queries";

const IMPORT_POLL_MS = 5000;

const importSettingsQuery = (workspaceId: ChatWorkspaceId | null) =>
  queryOptions({
    queryKey: ["chat", workspaceId, "import-settings"],
    queryFn: workspaceId
      ? ({ signal }) => fetchImportSettings(workspaceId, signal)
      : skipToken,
    refetchInterval: (query) =>
      importing(query.state.data) ? IMPORT_POLL_MS : false,
  });

const allConversationsQuery = (workspaceId: ChatWorkspaceId | null) =>
  queryOptions({
    queryKey: ["chat", workspaceId, "sidebar-all"],
    queryFn: workspaceId
      ? ({ signal }) => fetchSidebar(workspaceId, signal, "all")
      : skipToken,
  });

const importing = (settings: ImportSettings | undefined) =>
  settings?.conversations.some(
    (row) =>
      (settings.mode === "all" || row.enabled) && row.history !== "complete"
  ) ?? false;

export interface ChannelRow extends ChannelImport {
  readonly external: boolean;
  readonly title: string;
}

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
  const settings = useQuery(importSettingsQuery(manager ? workspaceId : null));
  const sidebar = useQuery(allConversationsQuery(manager ? workspaceId : null));
  const key = importSettingsQuery(workspaceId).queryKey;

  const patch = (update: (current: ImportSettings) => ImportSettings) =>
    queryClient.setQueryData(key, (current) =>
      current === undefined ? current : update(current)
    );

  const settled = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: key }),
      queryClient.invalidateQueries({
        queryKey: sidebarQuery(workspaceId).queryKey,
      }),
    ]);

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

  const members = membersById(sidebar.data?.members ?? []);
  const conversations = new Map(
    (sidebar.data?.rows ?? []).map((row) => [
      row.conversation.id,
      row.conversation,
    ])
  );
  const rows = (settings.data?.conversations ?? []).flatMap(
    (row): ChannelRow[] => {
      const conversation = conversations.get(row.conversationId);
      return conversation === undefined
        ? []
        : [
            {
              ...row,
              external: conversation.shared === "external",
              title:
                conversation.dmMemberId === null
                  ? `#${conversationTitle(conversation, members)}`
                  : conversationTitle(conversation, members),
            },
          ];
    }
  );

  return {
    manager,
    organization,
    slack,
    workspaceId,
    pickWorkspace: setPicked,
    settings,
    ready: settings.data !== undefined && sidebar.data !== undefined,
    rows: rows.sort((a, b) => a.title.localeCompare(b.title)),
    setMode: mode.mutate,
    setChannel: channel.mutate,
  };
}
