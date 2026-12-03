import type { Conversation, Presence } from "@avazal/schema/chat/chat";
import {
  ChatWorkspaceId,
  type ConversationId,
  type ExternalId,
} from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import { Schema } from "effect";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { sendHeartbeat } from "@/chat/api/realtime-api";
import { useChatWrite } from "@/chat/composer/sending/chat-write";
import {
  HEARTBEAT_EVERY_MS,
  presenceKey,
  TYPING_SEND_EVERY_MS,
  typingIn,
} from "@/chat/realtime/realtime-model";
import { realtimeStore } from "@/chat/realtime/realtime-store";
import { sendSlackTyping } from "@/chat/realtime/slack-typing";
import { agentsIn } from "@/chat/status/agent-status-model";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import {
  subscribeUserPresence,
  userPresent,
} from "@/lib/desktop/user-presence";

const WATCH_SETTLE_MS = 300;

const idsOf =
  <A>(decode: (input: readonly string[]) => readonly A[]) =>
  (key: string): readonly A[] =>
    key === "" ? [] : decode(key.split(","));
const workspaceIdsOf = idsOf(
  Schema.decodeUnknownSync(Schema.Array(ChatWorkspaceId))
);
const IGNORE = () => undefined;

const useSnapshot = () =>
  useSyncExternalStore(
    realtimeStore.subscribe,
    realtimeStore.snapshot,
    realtimeStore.snapshot
  );

export function useRealtimeHeartbeat(workspaceIds: readonly ChatWorkspaceId[]) {
  const key = workspaceIds.join(",");
  useEffect(() => {
    const ids = workspaceIdsOf(key);
    if (ids.length === 0) {
      return;
    }
    const controller = new AbortController();
    let settle: ReturnType<typeof setTimeout> | undefined;
    const beat = () => {
      if (!userPresent()) {
        return;
      }
      sendHeartbeat(
        { workspaceIds: ids, watching: realtimeStore.watched() },
        controller.signal
      )
        .then(({ workspaces }) => {
          if (controller.signal.aborted) {
            return;
          }
          for (const workspace of workspaces) {
            realtimeStore.presences(workspace.workspaceId, workspace.presences);
          }
        })
        .catch(IGNORE);
    };
    const soon = () => {
      if (settle !== undefined) {
        clearTimeout(settle);
      }
      settle = setTimeout(beat, WATCH_SETTLE_MS);
    };
    beat();
    const interval = setInterval(beat, HEARTBEAT_EVERY_MS);
    const unwatch = realtimeStore.onWatchChange(soon);
    const unsubscribe = subscribeUserPresence(beat);
    return () => {
      controller.abort();
      clearInterval(interval);
      if (settle !== undefined) {
        clearTimeout(settle);
      }
      unwatch();
      unsubscribe();
    };
  }, [key]);
}

export function useLivePresence(
  memberId: ExternalId | null,
  fallback: Presence | null = null
): Presence | null {
  const { workspaceId } = useChatDirectory();
  useEffect(() => {
    if (memberId === null) {
      return;
    }
    const unwatch = realtimeStore.watch([memberId]);
    return () => unwatch();
  }, [memberId]);
  const key =
    workspaceId === null || memberId === null
      ? null
      : presenceKey(workspaceId, memberId);
  return useSyncExternalStore(
    realtimeStore.subscribe,
    () =>
      key === null
        ? fallback
        : (realtimeStore.snapshot().state.presences.get(key) ?? fallback),
    () => fallback
  );
}

export function useTypingMembers(
  conversationId: ConversationId,
  threadRootId: ExternalId | null
): readonly ExternalId[] {
  const { at, state } = useSnapshot();
  return typingIn(state, conversationId, threadRootId, at);
}

export function useAgentStatuses(
  conversationId: ConversationId,
  threadRootId: ExternalId,
  latestReplyAt: Date | null
) {
  const { at, state } = useSnapshot();
  return agentsIn(
    state.agents,
    conversationId,
    threadRootId,
    latestReplyAt?.getTime() ?? 0,
    at
  );
}

export const useAgentsWorking = (
  conversationId: ConversationId,
  threadRootId: ExternalId
) =>
  useSyncExternalStore(
    realtimeStore.subscribe,
    () =>
      realtimeStore
        .snapshot()
        .state.agents.some(
          (entry) =>
            entry.conversationId === conversationId &&
            entry.threadRootId === threadRootId
        ),
    () => false
  );

export function useTypingClearsOnMessage(
  conversationId: ConversationId,
  threadRootId: ExternalId | null,
  messages: readonly ChatMessage[]
) {
  const last = messages.at(-1);
  const lastId = last?.id ?? null;
  const author = last?.author._tag === "Member" ? last.author.memberId : null;
  const seen = useRef(lastId);
  useEffect(() => {
    if (seen.current === lastId) {
      return;
    }
    seen.current = lastId;
    if (author !== null) {
      realtimeStore.spoke({ conversationId, threadRootId, memberId: author });
    }
  }, [conversationId, threadRootId, lastId, author]);
}

export function useTypingSignal(
  conversation: Conversation,
  threadRootId: ExternalId | null
) {
  const { capabilities, provider, workspaceId } = useChatDirectory();
  const { backend } = useChatWrite();
  const last = useRef(0);
  return (content: RichText) => {
    const now = Date.now();
    if (
      capabilities === null ||
      content.blocks.length === 0 ||
      !document.activeElement?.closest("[data-composer]") ||
      now - last.current < TYPING_SEND_EVERY_MS
    ) {
      return;
    }
    last.current = now;
    backend
      .typing({
        conversationId: conversation.id,
        ...(threadRootId === null ? {} : { threadRootId }),
      })
      .catch(IGNORE);
    if (provider === "slack" && workspaceId !== null) {
      sendSlackTyping({
        workspaceId,
        conversationId: conversation.externalId,
        threadRootId,
      });
    }
  };
}
