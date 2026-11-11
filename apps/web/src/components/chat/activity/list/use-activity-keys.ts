import type { SidebarRow } from "@avazal/schema/chat/api/read";
import type { ConversationId } from "@avazal/schema/chat/ids";
import { useKeymap } from "@avazal/ui/hooks/keyboard/use-keymap";
import { useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { isUnreadRow, neighbourOf } from "@/chat/activity/activity-groups";
import { useMarkConversationRead } from "@/chat/messages/use-mark-conversation-read";
import { patchChatSearch } from "@/chat/search/chat-search-patches";
import type { ShownActivityTab } from "@/chat/view/chat-view";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { chatKeyBlocked } from "@/components/chat/shell/chat-key-blocked";

export interface ActivityActions {
  readonly markAllRead: () => boolean;
  readonly markRead: () => boolean;
}

export function useActivityKeys({
  open,
  pinned,
  rows,
  tab,
}: {
  readonly open: ConversationId | null;
  readonly pinned: boolean;
  readonly rows: readonly SidebarRow[];
  readonly tab: ShownActivityTab;
}): ActivityActions {
  const navigate = useNavigate();
  const { workspaceId } = useChatDirectory();
  const markConversationRead = useMarkConversationRead();
  const read = (conversationId: ConversationId) => {
    if (workspaceId !== null) {
      markConversationRead({ conversationId, workspaceId });
    }
  };
  // Pin the auto-picked row in the URL so reading it (which unlists it) keeps the pane on it.
  useEffect(() => {
    if (!pinned && open !== null) {
      navigate({
        to: ".",
        search: patchChatSearch({
          kind: "activity",
          tab,
          conversationId: open,
        }),
        replace: true,
      }).catch(() => undefined);
    }
  }, [pinned, open, tab, navigate]);
  const step = (by: 1 | -1) => {
    const next = neighbourOf(rows, open, by);
    if (next !== null) {
      navigate({
        to: ".",
        search: patchChatSearch({
          kind: "activity",
          tab,
          conversationId: next,
        }),
      }).catch(() => undefined);
    }
    return next !== null;
  };
  // Marking read moves on, so E works through the list like an inbox.
  const markRead = () => {
    if (open === null) {
      return false;
    }
    read(open);
    step(1);
    return true;
  };
  const markAllRead = () => {
    for (const row of rows.filter(isUnreadRow)) {
      read(row.conversation.id);
    }
    return true;
  };
  useKeymap(
    {
      j: () => step(1),
      k: () => step(-1),
      e: markRead,
      "shift+e": markAllRead,
    },
    { ignore: chatKeyBlocked }
  );
  return { markAllRead, markRead };
}
