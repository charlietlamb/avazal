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
  isMemberUnlisted,
  keysShowingFile,
  patchCachedMember,
} from "@/chat/data/cached-chat";
import {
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
  isOlderPageKey,
  isResumableKey,
} from "@/chat/data/chat-keys";
import { refreshReads, refreshWorkspace } from "@/chat/data/chat-queries";
import { invalidateChat } from "@/chat/data/invalidate-chat";
import { patchCachedMessage, tombstoned } from "@/chat/messages/message-cache";
import { trimmedIdle, withArrived } from "@/chat/messages/message-window";
import { realtimeStore } from "@/chat/realtime/realtime-store";
import {
  parkResume,
  takeResume,
  trackResume,
} from "@/data/device-cache/resume-points";
import { documentKeys } from "@/documents/api/documents-queries";
import { canvasActivity } from "@/documents/canvas/canvas-activity";
import {
  connectEventStream,
  type EventStreamSource,
  type StreamClock,
  type StreamPresence,
} from "@/lib/network/event-stream";

const HEAD_ONLY = Number.MAX_SAFE_INTEGER;
export const READS_GAP_MS = 60_000;
const MEMBER_PATCH_LIMIT = 20;
const CATCH_UP_PAGES = 10;

const lostAt = new Map<string, number>();

interface ChatEventsOptions {
  readonly clock?: StreamClock;
  readonly create: () => EventStreamSource;
  readonly fetchProfile: (memberId: ExternalId) => Promise<MemberProfile>;
  readonly listEvents: (after: number) => Promise<ChatEventPage>;
  readonly presence?: StreamPresence;
  readonly queryClient: QueryClient;
  readonly workspaceId: ChatWorkspaceId;
}

export const connectChatEvents = ({
  clock,
  create,
  fetchProfile,
  listEvents,
  presence,
  queryClient,
  workspaceId,
}: ChatEventsOptions) => {
  let closed = false;
  let connected = false;
  let fresh = false;
  let cursor: number | null = null;
  let coldHead: number | null = null;
  let since = 0;
  let catching: Promise<void> | undefined;
  let queued: number | null | undefined;
  const scope = `chat:${workspaceId}`;
  const covers = (queryKey: QueryKey) => isResumableKey(workspaceId, queryKey);
  const recoveryCursor = () => cursor ?? coldHead;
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
  const lose = () => {
    if (!lostAt.has(scope)) {
      lostAt.set(scope, Date.now());
    }
  };
  const refreshAfterGap = () => {
    const lost = lostAt.get(scope);
    lostAt.delete(scope);
    if (lost !== undefined && Date.now() - lost >= READS_GAP_MS) {
      refreshReads(queryClient, workspaceId).catch(() => undefined);
    }
  };

  const baseline = async (setThrough: (through: number) => void) => {
    const { through } = await listEvents(HEAD_ONLY);
    if (closed) {
      return false;
    }
    since = Date.now();
    setThrough(through);
    return true;
  };

  const refetchAll = async () => {
    if (closed) {
      return;
    }
    cursor = null;
    coldHead = null;
    track();
    if (await baseline(advance)) {
      await refreshWorkspace(queryClient, workspaceId);
    }
  };

  const replay = async (after: number) => {
    const events: StoredChatEvent[] = [];
    let through = after;
    for (let pages = 0; pages < CATCH_UP_PAGES; pages += 1) {
      const page = await listEvents(through);
      events.push(...page.events);
      through = page.through;
      if (page.events.length < CHAT_EVENT_PAGE) {
        return Option.some({ events, through });
      }
    }
    return Option.none();
  };

  const catchUpFrom = async (after: number | null) => {
    const missed = after === null ? Option.none() : await replay(after);
    if (closed) {
      return null;
    }
    if (Option.isNone(missed)) {
      await refetchAll();
      return cursor;
    }
    const { events, through } = missed.value;
    if (cursor === null && events.length === 0) {
      coldHead = through;
    } else {
      apply({ workspaceId, seq: through, events, arrived: [] }, after);
    }
    return through;
  };

  const catchUp = (after = recoveryCursor()): Promise<void> => {
    queued =
      queued === undefined || queued === null || after === null
        ? after
        : Math.min(queued, after);
    if (catching !== undefined) {
      return catching;
    }
    const run = async () => {
      let reached: number | null = null;
      while (queued !== undefined) {
        const next =
          queued === null || reached === null
            ? queued
            : Math.max(queued, reached);
        queued = undefined;
        reached = await catchUpFrom(next);
      }
    };
    catching = run().finally(() => {
      queued = undefined;
      catching = undefined;
    });
    return catching;
  };

  const resync = () => {
    catchUp().catch(() =>
      refreshWorkspace(queryClient, workspaceId).catch(() => undefined)
    );
  };

  const recover = () => {
    realtimeStore.agentsLost();
    resync();
  };

  const start = async () => {
    const resumed = takeResume<number>(scope);
    if (resumed === undefined) {
      const baselined = await baseline((through) => {
        coldHead = through;
      });
      if (baselined) {
        await refreshReads(queryClient, workspaceId);
      }
      return;
    }
    cursor = resumed.through;
    since = resumed.since;
    await catchUp().catch(refetchAll);
  };

  const refreshMembers = (memberIds: readonly ExternalId[]) => {
    const changed = new Set(memberIds);
    if (changed.size > MEMBER_PATCH_LIMIT) {
      invalidate(chatKeys.directory(workspaceId));
      invalidate(chatKeys.conversationMembers(workspaceId));
      return;
    }
    for (const memberId of changed) {
      if (isMemberUnlisted(queryClient, workspaceId, memberId)) {
        invalidate(chatKeys.directory(workspaceId, "people"));
      }
      if (isMemberCached(queryClient, workspaceId, memberId)) {
        fetchProfile(memberId)
          .then(({ member }) =>
            patchCachedMember(queryClient, workspaceId, member)
          )
          .catch(() => undefined);
      }
    }
  };

  const paint = (arrived: ChatChangedFrame["arrived"]) => {
    for (const delivered of arrived) {
      const windows = queryClient.getQueryCache().findAll({
        queryKey: chatKeys.messages(workspaceId, delivered.conversationId),
        predicate: ({ queryKey }) => !isOlderPageKey(queryKey),
      });
      for (const query of windows) {
        const page = query.state.data as MessagePage | undefined;
        if (page !== undefined) {
          const next = withArrived(page, delivered);
          queryClient.setQueryData(
            query.queryKey,
            query.getObserversCount() === 0 ? trimmedIdle(next) : next
          );
        }
      }
    }
  };

  const apply = (frame: ChatChangedFrame, after = cursor) => {
    const events = frame.events.filter(({ seq }) => seq > (after ?? -1));
    const { arrived } = frame;
    advance(frame.seq);
    paint(arrived);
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

  const receive = (frame: ChatChangedFrame) => {
    if (cursor !== null && frame.seq <= cursor) {
      return;
    }
    const first = frame.events[0]?.seq ?? frame.seq;
    const after = recoveryCursor();
    const gap = fresh && after !== null && first > after + 1;
    fresh = false;
    if (gap) {
      paint(frame.arrived);
      resync();
      return;
    }
    apply(frame);
  };

  const close = connectEventStream({
    clock,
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
          invalidate(chatKeys.assistant);
        }),
      resync: recover,
    },
    onMessage: (data) =>
      Option.map(parseHint(data), (hint) =>
        hint.workspaceId === workspaceId ? receive(hint) : undefined
      ),
    onLost: lose,
    onOpen: () => {
      fresh = true;
      refreshAfterGap();
      if (connected) {
        recover();
      } else {
        start().catch(() => undefined);
      }
      connected = true;
    },
    presence,
  });
  return () => {
    if (!closed) {
      closed = true;
      close();
      if (cursor !== null) {
        parkResume(scope);
      } else if (connected) {
        queryClient
          .invalidateQueries({
            predicate: ({ queryKey }) => covers(queryKey),
            refetchType: "none",
          })
          .catch(() => undefined);
      }
    }
  };
};
