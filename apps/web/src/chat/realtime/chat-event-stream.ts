import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { Option } from "effect";
import { fetchChatEvents } from "@/chat/api/chat-api";
import {
  parseAgentStatusEvent,
  parseCanvasEvent,
  parseHint,
  parsePresenceEvent,
  parseTypingEvent,
  staleKeys,
} from "@/chat/data/chat-feed";
import { refreshChat, refreshWorkspace } from "@/chat/data/chat-queries";
import { realtimeStore } from "@/chat/realtime/realtime-store";
import { documentKeys } from "@/documents/api/documents-queries";
import { canvasActivity } from "@/documents/canvas/canvas-activity";
import {
  connectEventStream,
  type EventStreamSource,
} from "@/lib/network/event-stream";

const FIRST_LOOKBACK = 100;

interface ChatEventsOptions {
  readonly create: () => EventStreamSource;
  readonly queryClient: QueryClient;
  readonly workspaceId: ChatWorkspaceId;
}

export const connectChatEvents = ({
  create,
  queryClient,
  workspaceId,
}: ChatEventsOptions) => {
  let cursor: number | null = null;
  let connected = false;
  const invalidate = (queryKey: QueryKey) =>
    queryClient.invalidateQueries({ queryKey }).catch(() => undefined);

  const catchUp = async (seq: number) => {
    const after = cursor ?? Math.max(0, seq - FIRST_LOOKBACK);
    cursor = Math.max(after, seq);
    const { events } = await fetchChatEvents(workspaceId, after);
    for (const queryKey of staleKeys(workspaceId, events)) {
      invalidate(queryKey);
    }
  };

  return connectEventStream({
    create,
    listeners: {
      presence: (data) =>
        Option.map(parsePresenceEvent(data), (event) =>
          realtimeStore.presences(event.workspaceId, event.presences)
        ),
      typing: (data) =>
        Option.map(parseTypingEvent(data), realtimeStore.typing),
      "agent-status": (data) =>
        Option.map(parseAgentStatusEvent(data), realtimeStore.agentStatus),
      canvas: (data) =>
        Option.map(parseCanvasEvent(data), (event) => {
          canvasActivity.seen(event.fileId, event.memberId);
          invalidate(documentKeys.all);
        }),
      resync: () => {
        cursor = null;
        realtimeStore.agentsLost();
        refreshChat(queryClient).catch(() => undefined);
      },
    },
    onMessage: (data) =>
      Option.map(parseHint(data), (hint) =>
        hint.workspaceId === workspaceId
          ? catchUp(hint.seq).catch(() =>
              refreshWorkspace(queryClient, workspaceId)
            )
          : undefined
      ),
    onOpen: () => {
      if (connected) {
        realtimeStore.agentsLost();
        refreshWorkspace(queryClient, workspaceId).catch(() => undefined);
      }
      connected = true;
    },
    random: Math.random,
    setTimer: (run, delay) => setTimeout(run, delay),
    clearTimer: clearTimeout,
  });
};
