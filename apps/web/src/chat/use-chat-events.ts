import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import { useQueryClient } from "@tanstack/react-query";
import { Option } from "effect";
import { useEffect } from "react";
import { fetchChatEvents } from "@/chat/chat-api";
import {
  parseCanvasEvent,
  parseHint,
  parsePresenceEvent,
  parseTypingEvent,
  staleKeys,
} from "@/chat/chat-feed";
import { chatKeys } from "@/chat/chat-keys";
import { refreshChat, refreshWorkspace } from "@/chat/chat-queries";
import { realtimeStore } from "@/chat/realtime-store";
import { canvasActivity } from "@/documents/canvas-activity";
import { DOCUMENTS_KEY } from "@/documents/documents-queries";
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
    let connected = false;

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
        if (connected) {
          refreshWorkspace(queryClient, workspaceId).catch(() => undefined);
        }
        connected = true;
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
      next.addEventListener("canvas", (message) =>
        Option.map(parseCanvasEvent(message.data), (event) => {
          canvasActivity.seen(event.fileId, event.memberId);
          queryClient
            .invalidateQueries({ queryKey: DOCUMENTS_KEY })
            .catch(() => undefined);
        })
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

    const refreshReads = () =>
      queryClient
        .invalidateQueries({ queryKey: chatKeys.sidebar(workspaceId) })
        .catch(() => undefined);

    open();
    window.addEventListener("focus", refreshReads);
    return () => {
      window.removeEventListener("focus", refreshReads);
      close();
    };
  }, [queryClient, workspaceId]);
}
