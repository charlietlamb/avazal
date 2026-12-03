import { useKeymap } from "@avazal/ui/hooks/keyboard/use-keymap";
import { useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import type { ActivityStops } from "@/chat/activity/activity-stops";
import { useMarkWorkspaceRead } from "@/chat/activity/use-mark-workspace-read";
import { useReadStop } from "@/chat/activity/use-read-stop";
import { patchChatSearch } from "@/chat/search/chat-search-patches";
import { chatKeyBlocked } from "@/components/chat/shell/chat-key-blocked";

export interface ActivityActions {
  readonly markRead: () => boolean;
}

/* J / K step through the sidebar list, whether it lists conversations or
   threads; E marks the open one read and moves on, like an inbox. */
export function useActivityKeys({
  open,
  pinned,
  stops,
  unread,
}: ActivityStops & { readonly pinned: boolean }): ActivityActions {
  const navigate = useNavigate();
  const read = useReadStop();
  const markAllRead = useMarkWorkspaceRead(unread);
  // Pin the auto-picked stop in the URL so reading it (which unlists it) keeps the pane on it.
  const pin = pinned ? undefined : open?.view;
  const tab = pin?.tab;
  const conversationId = pin?.conversationId;
  const threadId = pin?.threadId;
  useEffect(() => {
    if (tab !== undefined && conversationId !== undefined) {
      navigate({
        to: ".",
        search: patchChatSearch({
          kind: "activity",
          tab,
          conversationId,
          ...(threadId === undefined ? {} : { threadId }),
        }),
        replace: true,
      }).catch(() => undefined);
    }
  }, [tab, conversationId, threadId, navigate]);
  const step = (by: 1 | -1) => {
    const index = stops.findIndex((stop) => stop.id === open?.id);
    const next = stops[index + by];
    if (next !== undefined) {
      navigate({ to: ".", search: patchChatSearch(next.view) }).catch(
        () => undefined
      );
    }
    return next !== undefined;
  };
  const markRead = () => {
    if (open === null) {
      return false;
    }
    read(open);
    step(1);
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
  return { markRead };
}
