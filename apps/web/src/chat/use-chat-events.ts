import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { connectChatEvents } from "@/chat/chat-event-stream";
import { chatKeys } from "@/chat/chat-keys";

export function useChatEvents(workspaceId: ChatWorkspaceId | null) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (workspaceId === null) {
      return;
    }
    const close = connectChatEvents({
      create: () => new EventSource("/v1/chat/events"),
      queryClient,
      workspaceId,
    });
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
