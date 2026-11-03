import type { ConversationId } from "@avazal/schema/chat-ids";
import {
  type RefObject,
  useEffectEvent,
  useLayoutEffect,
  useState,
} from "react";
import type { StreamItem } from "@/chat/stream-items";
import { useMessageActions } from "@/components/chat/message-actions-context";
import { useEscapeToMarkRead } from "@/components/chat/use-chat-keymap";

const unreadOf = (items: readonly StreamItem[]) => {
  const start = items.findIndex((item) => item.kind === "new");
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
    : { count: messages.length, first, last, since: first.sentAt };
};

type LinePlace = "above" | "visible" | "below" | "none";

const linePlace = (scroller: HTMLElement | null): LinePlace => {
  const line = scroller?.querySelector("[data-new-line]");
  if (scroller === null || line === null || line === undefined) {
    return "none";
  }
  const box = line.getBoundingClientRect();
  const view = scroller.getBoundingClientRect();
  if (box.bottom < view.top) {
    return "above";
  }
  return box.top > view.bottom ? "below" : "visible";
};

export function useUnreadLine({
  atBottom,
  conversationId,
  items,
  scroller,
}: {
  readonly atBottom: boolean;
  readonly conversationId: ConversationId;
  readonly items: readonly StreamItem[];
  readonly scroller: RefObject<HTMLElement | null>;
}) {
  const [place, setPlace] = useState<LinePlace>("none");
  const [seenUnread, setSeenUnread] = useState<string | null>(null);
  const value = useMessageActions();
  const unread = unreadOf(items);
  const firstUnreadId = unread?.first.id ?? null;
  const unreadSeen = firstUnreadId === null || seenUnread === firstUnreadId;
  const track = (element: HTMLElement | null) => {
    const next = linePlace(element);
    setPlace(next);
    if (next === "visible" && firstUnreadId !== null) {
      setSeenUnread(firstUnreadId);
    }
  };
  const trackLine = useEffectEvent(() => track(scroller.current));
  useLayoutEffect(() => {
    trackLine();
  }, [firstUnreadId]);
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
    jump: () =>
      scroller.current
        ?.querySelector("[data-new-line]")
        ?.scrollIntoView({ block: "center" }),
    jumpable,
    markRead,
    track,
  };
}
