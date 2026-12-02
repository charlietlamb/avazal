import type { ConversationId } from "@avazal/schema/chat/ids";
import { useMemo, useState } from "react";
import {
  dropNewLine,
  newLineKey,
  type StreamItem,
} from "@/chat/messages/stream-items";
import { useWindowAttention } from "@/lib/desktop/window-attention";

interface Arrivals {
  readonly conversationId: ConversationId;
  readonly loaded: boolean;
  readonly unread: string | null;
  readonly watched: string | null;
}

const advance = (
  seen: Arrivals,
  now: Omit<Arrivals, "watched"> & {
    readonly heldUnread: boolean;
    readonly watching: boolean;
  }
): Arrivals => {
  const same = seen.conversationId === now.conversationId;
  if (
    same &&
    seen.unread === now.unread &&
    seen.loaded === now.loaded &&
    (!now.heldUnread || seen.watched === null)
  ) {
    return seen;
  }
  const arrivedWhileWatching =
    same &&
    seen.loaded &&
    seen.unread === null &&
    now.unread !== null &&
    !now.heldUnread &&
    now.watching;
  const kept = same && !now.heldUnread ? seen.watched : null;
  return {
    conversationId: now.conversationId,
    loaded: now.loaded,
    unread: now.unread,
    watched: arrivedWhileWatching ? now.unread : kept,
  };
};

/* Messages that arrive while you watch the bottom are read as they land; a New line would flash in and drop out under you. */
export function useWatchedArrivals({
  atBottom,
  conversationId,
  heldUnread,
  items,
  loading,
}: {
  readonly atBottom: boolean;
  readonly conversationId: ConversationId;
  readonly heldUnread: boolean;
  readonly items: readonly StreamItem[];
  readonly loading: boolean;
}): readonly StreamItem[] {
  const attended = useWindowAttention();
  const unread = useMemo(
    () => (loading ? null : newLineKey(items)),
    [items, loading]
  );
  const [seen, setSeen] = useState<Arrivals>({
    conversationId,
    loaded: !loading,
    unread,
    watched: null,
  });
  const next = advance(seen, {
    conversationId,
    loaded: !loading,
    unread,
    heldUnread,
    watching: atBottom && attended,
  });
  if (next !== seen) {
    setSeen(next);
  }
  const hideLine = unread !== null && unread === next.watched;
  return useMemo(
    () => (hideLine ? dropNewLine(items) : items),
    [hideLine, items]
  );
}
