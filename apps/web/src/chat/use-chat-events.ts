import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import { useQueryClient } from "@tanstack/react-query";
import { Option } from "effect";
import { useEffect } from "react";
import { fetchChatEvents } from "@/chat/chat-api";
import { parseHint, staleKeys } from "@/chat/chat-feed";
import { refreshChat, refreshWorkspace } from "@/chat/chat-queries";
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
    let source: EventSource;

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
      source = new EventSource("/v1/chat/events");
      source.onopen = () => {
        attempt = 0;
        refreshWorkspace(queryClient, workspaceId).catch(() => undefined);
      };
      source.onmessage = (message) =>
        Option.map(parseHint(message.data), (hint) =>
          hint.workspaceId === workspaceId
            ? catchUp(hint.seq).catch(() =>
                refreshWorkspace(queryClient, workspaceId)
              )
            : undefined
        );
      source.addEventListener("resync", () => {
        cursor = null;
        refreshChat(queryClient).catch(() => undefined);
      });
      source.onerror = () => {
        if (source.readyState !== CLOSED) {
          return;
        }
        source.close();
        timer = setTimeout(open, reconnectDelay(attempt, Math.random()));
        attempt += 1;
      };
    };

    open();
    return () => {
      if (timer !== undefined) {
        clearTimeout(timer);
      }
      source.close();
    };
  }, [queryClient, workspaceId]);
}
