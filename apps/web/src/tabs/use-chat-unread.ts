import type { SidebarRow } from "@avazal/schema/chat-api";
import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import { useQueries, useQuery } from "@tanstack/react-query";
import { isDirect, unreadTotal } from "@/chat/chat-directory";
import { sidebarQuery, workspacesQuery } from "@/chat/chat-queries";
import type { TabIndicator } from "@/tabs/tab-indicator";
import { type ChatUnread, countIndicator } from "@/tabs/tab-indicator";

export interface ChatUnreadState {
  readonly activity: TabIndicator | null;
  readonly rows: ReadonlyMap<string, ChatUnread>;
}

const unreadOf = (row: SidebarRow): ChatUnread => ({
  direct: isDirect(row.conversation),
  mentions: row.mentions,
  muted: row.muted,
  unread: row.unread,
});

export function useChatUnread(
  tabWorkspaces: readonly ChatWorkspaceId[]
): ChatUnreadState {
  const connected = useQuery(workspacesQuery).data ?? [];
  const ids = [
    ...new Set([
      ...connected.map((connection) => connection.workspace.id),
      ...tabWorkspaces,
    ]),
  ];
  return useQueries({
    queries: ids.map((id) => sidebarQuery(id)),
    combine: (results) => {
      const pages = results.flatMap((result) =>
        result.data === undefined ? [] : [result.data]
      );
      return {
        activity: countIndicator(
          pages.reduce((total, page) => total + unreadTotal(page.rows), 0)
        ),
        rows: new Map(
          pages.flatMap((page) =>
            page.rows.map(
              (row) => [row.conversation.id, unreadOf(row)] as const
            )
          )
        ),
      };
    },
  });
}
