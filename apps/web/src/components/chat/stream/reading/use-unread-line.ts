import type { ConversationId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { useEffectEvent, useLayoutEffect, useRef, useState } from "react";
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
  let first: ChatMessage | null = null;
  let last: ChatMessage | null = null;
  let count = 0;
  for (let index = start + 1; index < items.length; index += 1) {
    const item = items[index];
    if (item?.kind === "message") {
      first ??= item.message;
      last = item.message;
      count += 1;
    }
  }
  return first === null || last === null
    ? null
    : { count, first, last, line: start, since: first.sentAt };
};

const headingOf = (items: readonly StreamItem[], line: number | null) =>
  line !== null && items[line - 1]?.kind === "day" ? line - 1 : line;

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

const unreadFit = (
  scroller: HTMLElement,
  line: number | null,
  count: number
): "fits" | "overflows" | "unknown" => {
  if (line === null) {
    return "fits";
  }
  const rows = [...scroller.querySelectorAll<HTMLElement>("[data-index]")]
    .map((row) => ({
      height: row.offsetHeight,
      index: Number(row.getAttribute("data-index")),
    }))
    .filter((row) => row.index >= line);
  const height = rows.reduce((sum, row) => sum + row.height, 0);
  if (height > scroller.clientHeight) {
    return "overflows";
  }
  return rows.length === count - line ? "fits" : "unknown";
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
  enabled = true,
  items,
  landOnLine,
  onReadStart,
  pinned,
  release,
  virtualizer,
}: {
  readonly atBottom: boolean;
  readonly conversationId: ConversationId;
  readonly enabled?: boolean;
  readonly items: readonly StreamItem[];
  readonly landOnLine: boolean;
  readonly onReadStart?: () => void;
  readonly pinned: () => boolean;
  readonly release: () => void;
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
  const jump = useJumpToLine(virtualizer, headingOf(items, lineIndex));
  const land = () => {
    const scroller = virtualizer.scrollElement;
    if (!landOnLine || landed.current === conversationId || scroller === null) {
      return;
    }
    const fit =
      pinned() && unread !== null && unread.count > 1
        ? unreadFit(scroller, lineIndex, items.length)
        : "fits";
    if (fit === "unknown") {
      return;
    }
    landed.current = conversationId;
    if (fit === "overflows") {
      release();
      jump();
    }
  };
  const track = () => {
    if (!enabled) {
      return;
    }
    land();
    const next = linePlace(virtualizer, lineIndex);
    const newest =
      firstUnreadId === null ? null : newestSeen(virtualizer, items);
    setPlace(next);
    setSeen((before) =>
      seenAfter(before, firstUnreadId, next === "visible", newest)
    );
  };
  const trackLine = useEffectEvent(track);
  const landOnRender = useEffectEvent(land);
  useLayoutEffect(() => {
    trackLine();
  }, [enabled, firstUnreadId]);
  useLayoutEffect(() => {
    landOnRender();
  });
  const jumpable =
    enabled && unread !== null && place === "above" && !unreadSeen
      ? unread
      : null;
  const markRead = () => {
    if (enabled && unread !== null) {
      onReadStart?.();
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
