import { useQueries, useQuery } from "@tanstack/react-query";
import { membersById } from "@/chat/chat-directory";
import { sidebarQuery, workspacesQuery } from "@/chat/chat-queries";
import { useCommandMenuWanted } from "@/command-menu/command-menu-state";
import { useCommandSource } from "@/command-menu/command-sources";
import { conversationGroup } from "@/components/chat/chat-menu-items";
import { useOpenTab } from "@/tabs/use-open-tab";

export function useChatPlacesSource() {
  const wanted = useCommandMenuWanted();
  const open = useOpenTab();
  const connections =
    useQuery({ ...workspacesQuery, enabled: wanted }).data ?? [];
  const sidebars = useQueries({
    queries: connections.map((connection) => ({
      ...sidebarQuery(connection.workspace.id),
      enabled: wanted,
    })),
  });
  useCommandSource({
    app: "chat",
    scope: "global",
    build: () =>
      connections.flatMap((connection, index) => {
        const sidebar = sidebars[index]?.data;
        return sidebar === undefined
          ? []
          : [
              conversationGroup({
                me: connection.account.memberId,
                members: membersById(sidebar.members),
                open,
                rows: sidebar.rows,
              }),
            ];
      }),
  });
}
