import { useQueries, useQuery } from "@tanstack/react-query";
import { membersById } from "@/chat/chat-directory";
import { conversationGroup } from "@/chat/chat-menu-items";
import { sidebarQuery, workspacesQuery } from "@/chat/chat-queries";
import { useCommandSource } from "@/command-menu/command-sources";
import { useOpenTab } from "@/tabs/use-open-tab";

export function useChatPlacesSource() {
  const open = useOpenTab();
  const connections = useQuery(workspacesQuery).data ?? [];
  const sidebars = useQueries({
    queries: connections.map((connection) =>
      sidebarQuery(connection.workspace.id)
    ),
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
