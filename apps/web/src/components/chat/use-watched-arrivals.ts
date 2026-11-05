import type { ConversationId } from "@avazal/schema/chat-ids";
import { useState } from "react";
import { dropNewLine, type StreamItem } from "@/chat/stream-items";
import { useWindowAttention } from "@/lib/window-attention";

interface Arrivals {
  readonly conversationId: ConversationId;
  readonly loaded: boolean;
  readonly unread: string | null;
  readonly watched: string | null;
}

const firstUnreadKey = (items: readonly StreamItem[]) => {
  const line = items.findIndex((item) => item.kind === "new");
  return line === -1 ? null : (items[line + 1]?.key ?? null);
};

const advance = (
  seen: Arrivals,
  now: Omit<Arrivals, "watched"> & { readonly watching: boolean }
): Arrivals => {
  const same = seen.conversationId === now.conversationId;
  if (same && seen.unread === now.unread && seen.loaded === now.loaded) {
    return seen;
  }
  const arrivedWhileWatching =
    same &&
    seen.loaded &&
    seen.unread === null &&
    now.unread !== null &&
    now.watching;
  const kept = same ? seen.watched : null;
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
  items,
  loading,
}: {
  readonly atBottom: boolean;
  readonly conversationId: ConversationId;
  readonly items: readonly StreamItem[];
  readonly loading: boolean;
}): readonly StreamItem[] {
  const attended = useWindowAttention();
  const unread = loading ? null : firstUnreadKey(items);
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
    watching: atBottom && attended,
  });
  if (next !== seen) {
    setSeen(next);
  }
  return unread !== null && unread === next.watched
    ? dropNewLine(items)
    : items;
}
