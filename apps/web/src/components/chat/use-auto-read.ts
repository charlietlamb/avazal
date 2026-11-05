import type { ReadCursor } from "@avazal/schema/chat";
import type { ConversationId, ExternalId } from "@avazal/schema/chat-ids";
import type { ChatMessage } from "@avazal/schema/chat-message";
import { useEffect, useEffectEvent, useRef } from "react";
import { isPendingId } from "@/chat/composer/outbox";
import { readsThrough } from "@/chat/message-cache";
import {
  useMessageActions,
  useMessageUi,
} from "@/components/chat/message-actions-context";
import { useWindowAttention } from "@/lib/window-attention";

const READ_DELAY_MS = 600;

const sentThreadReads = new Set<string>();

export const newestReadable = (messages: readonly ChatMessage[]) =>
  messages.findLast((message) => !isPendingId(message.id)) ?? null;

export function useAutoRead({
  conversationId,
  cursor,
  enabled,
  messages,
  threadRootId,
}: {
  readonly conversationId: ConversationId;
  readonly cursor: ReadCursor | null;
  readonly enabled: boolean;
  readonly messages: readonly ChatMessage[];
  readonly threadRootId: ExternalId | null;
}) {
  const value = useMessageActions();
  const store = value?.store;
  const held = useMessageUi(store, (ui) => ui.held === conversationId, false);
  const attended = useWindowAttention();
  const attempted = useRef<string | null>(null);
  const newest = newestReadable(messages);
  const newestId = newest?.id ?? null;
  const key = `${conversationId}:${threadRootId ?? ""}:${newestId ?? ""}`;
  const unread =
    newest !== null &&
    attempted.current !== key &&
    (threadRootId === null
      ? !readsThrough(cursor, newest)
      : !sentThreadReads.has(key));
  const send = useEffectEvent(async (messageId: ExternalId) => {
    attempted.current = key;
    const read = await value?.actions.markRead({
      conversationId,
      messageId,
      threadRootId,
    });
    if (read === true && threadRootId !== null) {
      sentThreadReads.add(key);
    }
  });

  useEffect(() => {
    if (!(enabled && attended) || held || !unread || newestId === null) {
      return;
    }
    const timer = setTimeout(() => send(newestId), READ_DELAY_MS);
    return () => clearTimeout(timer);
  }, [enabled, attended, held, unread, newestId]);

  useEffect(
    () => () => {
      attempted.current = null;
      if (store !== undefined && store.get().held === conversationId) {
        store.set({ held: null });
      }
    },
    [store, conversationId]
  );
}
