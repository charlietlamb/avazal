import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import { useQueryClient } from "@tanstack/react-query";
import { Option } from "effect";
import { useEffect } from "react";
import { fetchChatEvents } from "@/chat/chat-api";
import { parseHint, staleKeys } from "@/chat/chat-feed";
import {
  refreshChat,
  refreshWorkspace,
  sidebarQuery,
} from "@/chat/chat-queries";
import { parsePresenceEvent, parseTypingEvent } from "@/chat/realtime-api";
import { realtimeStore } from "@/chat/realtime-store";
import { reconnectDelay } from "@/mail/mail-event-source";

const CLOSED = 2;
const FIRST_LOOKBACK = 100;

export function useChatEvents(workspaceId: ChatWorkspaceId | null) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (workspaceId === null) {
      return;
    }
    let cursor: number | null = null;
    let attempt = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let source: EventSource | null = null;

    const catchUp = async (seq: number) => {
      const after = cursor ?? Math.max(0, seq - FIRST_LOOKBACK);
      cursor = Math.max(after, seq);
      const { events } = await fetchChatEvents(workspaceId, after);
      for (const queryKey of staleKeys(workspaceId, events)) {
        queryClient.invalidateQueries({ queryKey }).catch(() => undefined);
      }
    };

    const open = () => {
      timer = undefined;
      const next = new EventSource("/v1/chat/events");
      source = next;
      next.onopen = () => {
        attempt = 0;
        refreshWorkspace(queryClient, workspaceId).catch(() => undefined);
      };
      next.onmessage = (message) =>
        Option.map(parseHint(message.data), (hint) =>
          hint.workspaceId === workspaceId
            ? catchUp(hint.seq).catch(() =>
                refreshWorkspace(queryClient, workspaceId)
              )
            : undefined
        );
      next.addEventListener("presence", (message) =>
        Option.map(parsePresenceEvent(message.data), (event) =>
          realtimeStore.presences(event.workspaceId, event.presences)
        )
      );
      next.addEventListener("typing", (message) =>
        Option.map(parseTypingEvent(message.data), realtimeStore.typing)
      );
      next.addEventListener("resync", () => {
        cursor = null;
        refreshChat(queryClient).catch(() => undefined);
      });
      next.onerror = () => {
        if (next.readyState !== CLOSED) {
          return;
        }
        next.close();
        timer = setTimeout(open, reconnectDelay(attempt, Math.random()));
        attempt += 1;
      };
    };

    const close = () => {
      if (timer !== undefined) {
        clearTimeout(timer);
        timer = undefined;
      }
      source?.close();
      source = null;
    };

    const followVisibility = () => {
      if (document.visibilityState === "hidden") {
        close();
        return;
      }
      if (source === null && timer === undefined) {
        open();
      }
    };

    const refreshReads = () =>
      queryClient
        .invalidateQueries({ queryKey: sidebarQuery(workspaceId).queryKey })
        .catch(() => undefined);

    followVisibility();
    document.addEventListener("visibilitychange", followVisibility);
    window.addEventListener("focus", refreshReads);
    return () => {
      document.removeEventListener("visibilitychange", followVisibility);
      window.removeEventListener("focus", refreshReads);
      close();
    };
  }, [queryClient, workspaceId]);
}
