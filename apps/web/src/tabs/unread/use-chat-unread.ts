import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { useQueries, useQuery } from "@tanstack/react-query";
import { sidebarQuery, workspacesQuery } from "@/chat/data/chat-queries";
import { type ChatUnread, chatUnreadOf } from "@/chat/sidebar/sidebar-unread";
import type { RailAttention } from "@/components/shell/rail/rail-spaces";
import type { TabIndicator } from "@/tabs/bar/tab-indicator";
import {
  chatRailAttention,
  countIndicator,
  rowsAttention,
} from "@/tabs/bar/tab-indicator";

export interface ChatUnreadState {
  readonly activity: TabIndicator | null;
  readonly rail: RailAttention;
  readonly rows: ReadonlyMap<string, ChatUnread>;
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
        (sum, page) => sum + rowsAttention(page.rows),
        0
      );
      return {
        activity: countIndicator(total),
        rail: chatRailAttention(pages),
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
