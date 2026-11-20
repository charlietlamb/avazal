import type { MessagePage } from "@avazal/schema/chat/api/read";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import type { ChatChangedFrame } from "@avazal/schema/chat/live-events";
import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { Option } from "effect";
import {
  deliveredKey,
  parseAgentStatusEvent,
  parseCanvasEvent,
  parseHint,
  parsePresenceEvent,
  parseTypingEvent,
  staleKeys,
} from "@/chat/data/chat-feed";
import { chatKeys } from "@/chat/data/chat-keys";
import { refreshChat, refreshWorkspace } from "@/chat/data/chat-queries";
import { patchCachedMessage, tombstoned } from "@/chat/messages/message-cache";
import { withArrived } from "@/chat/messages/message-window";
import { realtimeStore } from "@/chat/realtime/realtime-store";
import { documentKeys } from "@/documents/api/documents-queries";
import { canvasActivity } from "@/documents/canvas/canvas-activity";
import {
  connectEventStream,
  type EventStreamSource,
} from "@/lib/network/event-stream";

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
  let connected = false;
  const invalidate = (queryKey: QueryKey) =>
    queryClient.invalidateQueries({ queryKey }).catch(() => undefined);

  const apply = ({ arrived, events }: ChatChangedFrame) => {
    for (const delivered of arrived) {
      queryClient.setQueriesData<MessagePage>(
        { queryKey: chatKeys.messages(workspaceId, delivered.conversationId) },
        (page) => page && withArrived(page, delivered)
      );
    }
    for (const { event, createdAt } of events) {
      if (event._tag === "message.deleted") {
        patchCachedMessage(
          queryClient,
          workspaceId,
          event,
          tombstoned(createdAt)
        );
      }
    }
    const hydrated = new Set(
      arrived.flatMap(({ conversationId, messages }) =>
        messages.map((message) => deliveredKey(conversationId, message.id))
      )
    );
    for (const queryKey of staleKeys(workspaceId, events, hydrated)) {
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
        realtimeStore.agentsLost();
        refreshChat(queryClient).catch(() => undefined);
      },
    },
    onMessage: (data) =>
      Option.map(parseHint(data), (hint) =>
        hint.workspaceId === workspaceId ? apply(hint) : undefined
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
