import {
  CHAT_EVENT_PAGE,
  type ChatEventPage,
} from "@avazal/schema/chat/api/events";
import type { MemberProfile, MessagePage } from "@avazal/schema/chat/api/read";
import type { StoredChatEvent } from "@avazal/schema/chat/chat";
import type { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import type { ChatChangedFrame } from "@avazal/schema/chat/live-events";
import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { Option } from "effect";
import {
  isMemberCached,
  keysShowingFile,
  patchCachedMember,
} from "@/chat/data/cached-chat";
import {
  ASSISTANT_KEY,
  deliveredKey,
  parseAgentStatusEvent,
  parseAmbientEvent,
  parseCanvasEvent,
  parseHint,
  parsePresenceEvent,
  parseTypingEvent,
  staleKeys,
} from "@/chat/data/chat-feed";
import {
  chatKeys,
  isFileTasksKey,
  isResumableKey,
} from "@/chat/data/chat-keys";
import { refreshWorkspace } from "@/chat/data/chat-queries";
import { invalidateChat } from "@/chat/data/invalidate-chat";
import { patchCachedMessage, tombstoned } from "@/chat/messages/message-cache";
import { withArrived } from "@/chat/messages/message-window";
import { realtimeStore } from "@/chat/realtime/realtime-store";
import { takeResume, trackResume } from "@/data/device-cache/resume-points";
import { documentKeys } from "@/documents/api/documents-queries";
import { canvasActivity } from "@/documents/canvas/canvas-activity";
import {
  connectEventStream,
  type EventStreamSource,
  type StreamPresence,
} from "@/lib/network/event-stream";

const HEAD_ONLY = Number.MAX_SAFE_INTEGER;

interface ChatEventsOptions {
  readonly create: () => EventStreamSource;
  readonly fetchProfile: (memberId: ExternalId) => Promise<MemberProfile>;
  readonly listEvents: (after: number) => Promise<ChatEventPage>;
  readonly presence?: StreamPresence;
  readonly queryClient: QueryClient;
  readonly workspaceId: ChatWorkspaceId;
}

export const connectChatEvents = ({
  create,
  fetchProfile,
  listEvents,
  presence,
  queryClient,
  workspaceId,
}: ChatEventsOptions) => {
  let connected = false;
  let cursor: number | null = null;
  let since = 0;
  const scope = `chat:${workspaceId}`;
  const covers = (queryKey: QueryKey) => isResumableKey(workspaceId, queryKey);
  const track = () =>
    trackResume(
      scope,
      covers,
      cursor === null ? null : { since, through: cursor }
    );
  const invalidate = (queryKey: QueryKey) =>
    invalidateChat(queryClient, queryKey).catch(() => undefined);
  const advance = (through: number) => {
    cursor = Math.max(cursor ?? 0, through);
    track();
  };
  const unseen = (events: readonly StoredChatEvent[]) =>
    events.filter(({ seq }) => seq > (cursor ?? -1));

  const baseline = () =>
    listEvents(HEAD_ONLY).then((page) => {
      since = Date.now();
      advance(page.through);
    });

  const refetchAll = async () => {
    cursor = null;
    track();
    await baseline();
    await refreshWorkspace(queryClient, workspaceId);
  };

  const catchUp = async () => {
    if (cursor !== null) {
      const page = await listEvents(cursor);
      if (page.events.length < CHAT_EVENT_PAGE) {
        apply({
          workspaceId,
          seq: page.through,
          events: page.events,
          arrived: [],
        });
        return;
      }
    }
    await refetchAll();
  };

  const recover = () => {
    realtimeStore.agentsLost();
    catchUp().catch(() =>
      refreshWorkspace(queryClient, workspaceId).catch(() => undefined)
    );
  };

  const start = () => {
    const resumed = takeResume<number>(scope);
    if (resumed === undefined) {
      return baseline();
    }
    cursor = resumed.through;
    since = resumed.since;
    return catchUp().catch(refetchAll);
  };

  const refreshMembers = (memberIds: readonly ExternalId[]) => {
    for (const memberId of new Set(memberIds)) {
      if (isMemberCached(queryClient, workspaceId, memberId)) {
        fetchProfile(memberId)
          .then(({ member }) =>
            patchCachedMember(queryClient, workspaceId, member)
          )
          .catch(() => undefined);
      }
    }
  };

  const apply = (frame: ChatChangedFrame) => {
    const events = unseen(frame.events);
    const { arrived } = frame;
    advance(frame.seq);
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
    for (const queryKey of [
      ...staleKeys(workspaceId, events, hydrated),
      ...events.flatMap(({ event }) =>
        event._tag === "file.changed" || event._tag === "task.changed"
          ? keysShowingFile(queryClient, workspaceId, event.fileId)
          : []
      ),
    ]) {
      invalidate(queryKey);
    }
    refreshMembers(
      events.flatMap(({ event }) =>
        event._tag === "member.changed" ? [event.memberId] : []
      )
    );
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
          queryClient
            .invalidateQueries({
              predicate: ({ queryKey }) =>
                isFileTasksKey(event.workspaceId, event.fileId)(queryKey),
            })
            .catch(() => undefined);
        }),
      ambient: (data) =>
        Option.map(parseAmbientEvent(data), () => {
          invalidate(ASSISTANT_KEY);
        }),
      resync: recover,
    },
    onMessage: (data) =>
      Option.map(parseHint(data), (hint) =>
        hint.workspaceId === workspaceId ? apply(hint) : undefined
      ),
    onOpen: () => {
      if (connected) {
        recover();
      } else {
        start().catch(() => undefined);
      }
      connected = true;
    },
    presence,
    random: Math.random,
    setTimer: (run, delay) => setTimeout(run, delay),
    clearTimer: clearTimeout,
  });
};
