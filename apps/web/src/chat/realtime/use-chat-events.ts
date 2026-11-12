import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { chatKeys } from "@/chat/data/chat-keys";
import { connectChatEvents } from "@/chat/realtime/chat-event-stream";
import { shareConnection } from "@/lib/network/shared-connection";

export function useChatEvents(workspaceId: ChatWorkspaceId | null) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (workspaceId === null) {
      return;
    }
    const close = shareConnection(`chat:${workspaceId}`, () =>
      connectChatEvents({
        create: () => new EventSource("/v1/chat/events"),
        queryClient,
        workspaceId,
      })
    );
    const refreshReads = () =>
      queryClient
        .invalidateQueries({ queryKey: chatKeys.sidebar(workspaceId) })
        .catch(() => undefined);
    window.addEventListener("focus", refreshReads);
    return () => {
      window.removeEventListener("focus", refreshReads);
      close();
    };
  }, [queryClient, workspaceId]);
}
