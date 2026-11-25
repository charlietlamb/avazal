import type { ChatCapabilities } from "@avazal/schema/chat/chat";
import {
  type QueryClient,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { orgsById } from "@/chat/channels/channel-admin";
import { chatCommandView } from "@/chat/commands/chat-commands";
import { sidebarQuery, workspacesQuery } from "@/chat/data/chat-queries";
import {
  conversationTitle,
  membersById,
} from "@/chat/directory/chat-directory";
import { searchFor } from "@/chat/search/chat-search-patches";
import { canvasDirectoryQuery } from "@/chat/surfaces/surfaces-queries";
import { useCommandMenuWanted } from "@/command-menu/command-menu-state";
import { useCommandSource } from "@/command-menu/sources/command-sources";
import { canvasGroups } from "@/components/chat/shell/canvas-menu-items";
import {
  chatViewsGroup,
  conversationGroup,
} from "@/components/chat/shell/chat-menu-items";
import { whenIdle } from "@/lib/when-idle";
import { useOpenTab } from "@/tabs/navigation/use-open-tab";

const hasDirectory = (capabilities: ChatCapabilities) =>
  capabilities.canvases || capabilities.lists;

/* Waits for the first load's own requests so the directory never competes with them. */
const whenQuiet = (queryClient: QueryClient, run: () => void) => {
  let cancel = whenIdle(function check() {
    if (queryClient.isFetching() === 0) {
      run();
      return;
    }
    cancel = whenIdle(check);
  });
  return () => cancel();
};

const useWarmCanvasDirectories = () => {
  const queryClient = useQueryClient();
  useEffect(
    () =>
      whenQuiet(queryClient, () => {
        queryClient
          .fetchQuery(workspacesQuery)
          .then((connections) =>
            Promise.all(
              connections.flatMap((connection) =>
                hasDirectory(connection.workspace.capabilities)
                  ? [
                      queryClient.prefetchQuery(
                        canvasDirectoryQuery(connection.workspace.id)
                      ),
                    ]
                  : []
              )
            )
          )
          .catch(() => undefined);
      }),
    [queryClient]
  );
};

export function useChatPlacesSource() {
  useWarmCanvasDirectories();
  const wanted = useCommandMenuWanted();
  const open = useOpenTab();
  const navigate = useNavigate();
  const connections =
    useQuery({ ...workspacesQuery, enabled: wanted }).data ?? [];
  const sidebars = useQueries({
    queries: connections.map((connection) => ({
      ...sidebarQuery(connection.workspace.id),
      enabled: wanted,
    })),
  });
  const directories = useQueries({
    queries: connections.map((connection) => ({
      ...canvasDirectoryQuery(connection.workspace.id),
      enabled: wanted && hasDirectory(connection.workspace.capabilities),
    })),
  });
  useCommandSource({
    app: "chat",
    scope: "global",
    build: () => [
      chatViewsGroup((id) => {
        const view = chatCommandView(id);
        if (view !== null) {
          navigate({ to: "/chat", search: searchFor(view) }).catch(
            () => undefined
          );
        }
      }),
      ...connections.flatMap((connection, index) => {
        const sidebar = sidebars[index]?.data;
        const directory = hasDirectory(connection.workspace.capabilities)
          ? directories[index]?.data
          : undefined;
        const members = membersById(sidebar?.members ?? []);
        return [
          ...(sidebar === undefined
            ? []
            : [
                conversationGroup({
                  me: connection.account.memberId,
                  members,
                  open,
                  orgs: orgsById(sidebar.orgs),
                  rows: sidebar.rows,
                }),
              ]),
          ...(directory === undefined
            ? []
            : canvasGroups({
                conversations: new Map(
                  (sidebar?.rows ?? []).map((row) => [
                    row.conversation.id,
                    row.conversation,
                  ])
                ),
                directory,
                open: (search) => navigate({ to: "/chat", search }),
                titleOf: (conversation) =>
                  conversationTitle(conversation, members),
                workspaceId: connection.workspace.id,
              })),
        ];
      }),
    ],
  });
}
