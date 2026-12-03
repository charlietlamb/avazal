import type { ReadCursor } from "@avazal/schema/chat/chat";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { useEffect, useEffectEvent, useRef } from "react";
import { newestReadable } from "@/chat/messages/history/newest-readable";
import { readsThrough } from "@/chat/messages/message-cache";
import {
  useMessageActions,
  useMessageUi,
} from "@/components/chat/message/message-actions-context";
import { useWindowAttention } from "@/lib/desktop/window-attention";

const READ_DELAY_MS = 600;

const sentThreadReads = new Set<string>();

export function useAutoRead({
  conversationId,
  cursor,
  enabled,
  messages,
  onReadStart,
  threadRootId,
}: {
  readonly conversationId: ConversationId;
  readonly cursor: ReadCursor | null;
  readonly enabled: boolean;
  readonly messages: readonly ChatMessage[];
  readonly onReadStart?: () => void;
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
    newest !== null && (threadRootId !== null || !readsThrough(cursor, newest));
  const send = useEffectEvent(
    async (messageId: ExternalId, pendingKey: string) => {
      if (
        !unread ||
        newestId !== messageId ||
        key !== pendingKey ||
        attempted.current === key ||
        (threadRootId !== null && sentThreadReads.has(key))
      ) {
        return;
      }
      attempted.current = key;
      onReadStart?.();
      const read = await value?.actions.markRead({
        conversationId,
        messageId,
        threadRootId,
      });
      if (read === true && threadRootId !== null) {
        sentThreadReads.add(key);
      }
    }
  );

  useEffect(() => {
    if (!(enabled && attended) || held || !unread || newestId === null) {
      return;
    }
    const timer = setTimeout(() => send(newestId, key), READ_DELAY_MS);
    return () => clearTimeout(timer);
  }, [enabled, attended, held, unread, newestId, key]);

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
