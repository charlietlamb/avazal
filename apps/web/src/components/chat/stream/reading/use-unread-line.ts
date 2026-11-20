import type { ConversationId } from "@avazal/schema/chat/ids";
import { useEffectEvent, useLayoutEffect, useState } from "react";
import type { StreamItem } from "@/chat/messages/stream-items";
import { useMessageActions } from "@/components/chat/message/message-actions-context";
import { useEscapeToMarkRead } from "@/components/chat/stream/reading/use-escape-to-mark-read";
import { useJumpToLine } from "@/components/chat/stream/reading/use-jump-to-line";
import type { StreamVirtualizer } from "@/components/chat/stream/use-stream-virtualizer";

const unreadOf = (items: readonly StreamItem[]) => {
  const start = items.findIndex((item) => item.kind === "new" && !item.read);
  if (start === -1) {
    return null;
  }
  const messages = items
    .slice(start)
    .flatMap((item) => (item.kind === "message" ? [item.message] : []));
  const first = messages[0];
  const last = messages.at(-1);
  return first === undefined || last === undefined
    ? null
    : { count: messages.length, first, last, line: start, since: first.sentAt };
};

type LinePlace = "above" | "visible" | "below" | "none";

const linePlace = (
  virtualizer: StreamVirtualizer,
  index: number | null
): LinePlace => {
  const scroller = virtualizer.scrollElement;
  const row = index === null ? undefined : virtualizer.measurementsCache[index];
  if (scroller === null || row === undefined) {
    return "none";
  }
  const line = scroller.querySelector("[data-new-line]");
  if (line === null) {
    return row.start < scroller.scrollTop ? "above" : "below";
  }
  const view = scroller.getBoundingClientRect();
  const box = line.getBoundingClientRect();
  if (box.bottom < view.top) {
    return "above";
  }
  return box.top > view.bottom ? "below" : "visible";
};

export function useUnreadLine({
  atBottom,
  conversationId,
  items,
  rendered,
  virtualizer,
}: {
  readonly atBottom: boolean;
  readonly conversationId: ConversationId;
  readonly items: readonly StreamItem[];
  readonly rendered: number;
  readonly virtualizer: StreamVirtualizer;
}) {
  const [place, setPlace] = useState<LinePlace>("none");
  const [seenUnread, setSeenUnread] = useState<string | null>(null);
  const value = useMessageActions();
  const unread = unreadOf(items);
  const firstUnreadId = unread?.first.id ?? null;
  const unreadSeen = firstUnreadId === null || seenUnread === firstUnreadId;
  const lineIndex = unread === null ? null : unread.line;
  const track = () => {
    const next = linePlace(virtualizer, lineIndex);
    setPlace(next);
    if (next === "visible" && firstUnreadId !== null) {
      setSeenUnread(firstUnreadId);
    }
  };
  const trackLine = useEffectEvent(track);
  /* A stream too short to scroll never fires a scroll event, so the line is checked again once its rows render. */
  useLayoutEffect(() => {
    trackLine();
  }, [firstUnreadId, rendered]);
  const jumpable =
    unread !== null && place === "above" && !unreadSeen ? unread : null;
  const markRead = () => {
    if (unread !== null) {
      value?.actions.markRead({
        conversationId,
        messageId: unread.last.id,
        threadRootId: null,
      });
    }
  };
  useEscapeToMarkRead(jumpable === null ? null : markRead);
  const jump = useJumpToLine(virtualizer, lineIndex);
  return {
    caughtUp: atBottom && unreadSeen,
    jump,
    jumpable,
    markRead,
    track,
  };
}
