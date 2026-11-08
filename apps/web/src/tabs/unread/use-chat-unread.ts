import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { useQueries, useQuery } from "@tanstack/react-query";
import { sidebarQuery, workspacesQuery } from "@/chat/data/chat-queries";
import { unreadTotal } from "@/chat/directory/chat-directory";
import type { TabIndicator } from "@/tabs/bar/tab-indicator";
import {
  type ChatUnread,
  chatUnreadOf,
  countIndicator,
} from "@/tabs/bar/tab-indicator";

export interface ChatUnreadState {
  readonly activity: TabIndicator | null;
  readonly rows: ReadonlyMap<string, ChatUnread>;
  readonly total: number;
}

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
      const total = pages.reduce(
        (sum, page) => sum + unreadTotal(page.rows),
        0
      );
      return {
        activity: countIndicator(total),
        total,
        rows: new Map(
          pages.flatMap((page) =>
            page.rows.map(
              (row) => [row.conversation.id, chatUnreadOf(row)] as const
            )
          )
        ),
      };
    },
  });
}
