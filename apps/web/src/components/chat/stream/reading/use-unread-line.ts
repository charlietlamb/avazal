import type { ConversationId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import type { StreamItem } from "@/chat/messages/stream-items";
import { useMessageActions } from "@/components/chat/message/message-actions-context";
import { useEscapeToMarkRead } from "@/components/chat/stream/reading/use-escape-to-mark-read";
import { useJumpToLine } from "@/components/chat/stream/reading/use-jump-to-line";
import { isNearBottom } from "@/components/chat/stream/stream-scroll-position";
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

/* A message counts as seen once its bottom edge has been on screen. */
const newestSeen = (
  virtualizer: StreamVirtualizer,
  items: readonly StreamItem[]
): ChatMessage | null => {
  const scroller = virtualizer.scrollElement;
  if (scroller === null) {
    return null;
  }
  const view = scroller.getBoundingClientRect();
  const seen = [...scroller.querySelectorAll("[data-index]")].flatMap((row) => {
    const box = row.getBoundingClientRect();
    const item = items[Number(row.getAttribute("data-index"))];
    return box.bottom > view.top &&
      box.bottom <= view.bottom + 1 &&
      item?.kind === "message"
      ? [item.message]
      : [];
  });
  return seen.reduce<ChatMessage | null>(
    (newest, message) =>
      newest === null || message.sentAt > newest.sentAt ? message : newest,
    null
  );
};

interface Seen {
  readonly line: string | null;
  readonly through: ChatMessage | null;
}

const seenAfter = (
  seen: Seen,
  line: string | null,
  lineVisible: boolean,
  newest: ChatMessage | null
): Seen => {
  const same = seen.line === line;
  if (line === null || !(same || lineVisible)) {
    return seen;
  }
  const kept = same ? seen.through : null;
  const through =
    newest !== null && (kept === null || newest.sentAt > kept.sentAt)
      ? newest
      : kept;
  return same && through === kept ? seen : { line, through };
};

export function useUnreadLine({
  atBottom,
  conversationId,
  items,
  landOnLine,
  virtualizer,
}: {
  readonly atBottom: boolean;
  readonly conversationId: ConversationId;
  readonly items: readonly StreamItem[];
  readonly landOnLine: boolean;
  readonly virtualizer: StreamVirtualizer;
}) {
  const [place, setPlace] = useState<LinePlace>("none");
  const [seen, setSeen] = useState<Seen>({ line: null, through: null });
  const landed = useRef<ConversationId | null>(null);
  const value = useMessageActions();
  const unread = unreadOf(items);
  const firstUnreadId = unread?.first.id ?? null;
  const unreadSeen = firstUnreadId === null || seen.line === firstUnreadId;
  const lineIndex = unread === null ? null : unread.line;
  const track = () => {
    const next = linePlace(virtualizer, lineIndex);
    setPlace(next);
    setSeen((before) =>
      seenAfter(
        before,
        firstUnreadId,
        next === "visible",
        newestSeen(virtualizer, items)
      )
    );
  };
  const jump = useJumpToLine(virtualizer, lineIndex);
  const trackLine = useEffectEvent(track);
  const land = useEffectEvent(() => {
    const scroller = virtualizer.scrollElement;
    landed.current = conversationId;
    if (
      scroller !== null &&
      isNearBottom(scroller) &&
      linePlace(virtualizer, lineIndex) === "above"
    ) {
      jump();
    }
  });
  useLayoutEffect(() => {
    trackLine();
  }, [firstUnreadId]);
  useLayoutEffect(() => {
    if (landOnLine && landed.current !== conversationId) {
      land();
    }
  }, [conversationId, landOnLine]);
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
  return {
    caughtUp: atBottom && unreadSeen,
    jump,
    jumpable,
    markRead,
    seenThrough: unreadSeen ? seen.through : null,
    track,
  };
}
