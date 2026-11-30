import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { fetchChatEvents } from "@/chat/api/chat-api";
import { fetchProfile } from "@/chat/api/directory-api";
import { connectChatEvents } from "@/chat/realtime/chat-event-stream";
import { userPresence } from "@/lib/desktop/user-presence";
import {
  shareConnection,
  VIEW_SWITCH_LINGER_MS,
} from "@/lib/network/shared-connection";

export function useChatEvents(workspaceId: ChatWorkspaceId | null) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (workspaceId === null) {
      return;
    }
    return shareConnection(
      `chat:${workspaceId}`,
      () =>
        connectChatEvents({
          create: () => new EventSource("/v1/chat/events"),
          fetchProfile: (memberId) => fetchProfile(workspaceId, memberId),
          listEvents: (after) => fetchChatEvents(workspaceId, after),
          presence: userPresence,
          queryClient,
          workspaceId,
        }),
      VIEW_SWITCH_LINGER_MS
    );
  }, [queryClient, workspaceId]);
}
