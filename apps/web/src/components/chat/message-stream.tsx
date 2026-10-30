import type { Conversation } from "@avazal/schema/chat";
import { Divider } from "@avazal/ui/components/divider";
import { cn } from "@avazal/ui/lib/utils";
import {
  type ReactNode,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { PendingEntries } from "@/chat/composer/use-pending-messages";
import type { StreamItem } from "@/chat/stream-items";
import type { OlderMessages } from "@/chat/use-older-messages";
import { HistoryEdge } from "@/components/chat/history-edge";
import { JumpToUnread } from "@/components/chat/jump-to-unread";
import { DeletedMessage } from "@/components/chat/message/deleted-message";
import { FollowUpMessage } from "@/components/chat/message/follow-up-message";
import { STREAM_INSET } from "@/components/chat/message/message-inset";
import { StreamMessage } from "@/components/chat/message/stream-message";
import { useMessageActions } from "@/components/chat/message-actions-context";
import { MessageLoading } from "@/components/chat/message-loading";
import { OutboxMessage } from "@/components/chat/outbox-message";
import { MembershipRow, SystemRow } from "@/components/chat/system-row";
import { useEscapeToMarkRead } from "@/components/chat/use-chat-keymap";
import { useStickToBottom } from "@/components/chat/use-stick-to-bottom";

const continues = (next: StreamItem | undefined) =>
  next?.kind === "message" && next.grouped;

function Row({
  channel,
  continued,
  conversation,
  item,
  pending,
}: {
  readonly channel: string | null;
  readonly continued: boolean;
  readonly conversation: Conversation;
  readonly item: StreamItem;
  readonly pending: PendingEntries;
}) {
  switch (item.kind) {
    case "day":
      return (
        <Divider data-day-divider="" variant="quiet">
          <Divider.Label>{item.label}</Divider.Label>
          <Divider.Rule />
        </Divider>
      );
    case "new":
      return (
        <Divider data-new-line="" variant="strong">
          <Divider.Label>New</Divider.Label>
          <Divider.Rule />
        </Divider>
      );
    case "members":
      return <MembershipRow messages={item.messages} />;
    default: {
      const outgoing = pending.get(item.message.id);
      if (outgoing !== undefined) {
        return (
          <OutboxMessage
            continued={continued}
            conversation={conversation}
            entry={outgoing}
            grouped={item.grouped}
            inset="stream"
            message={item.message}
          />
        );
      }
      if (item.message.kind === "system") {
        return <SystemRow channel={channel} message={item.message} />;
      }
      if (item.message.deletedAt !== null) {
        return (
          <DeletedMessage className={STREAM_INSET} message={item.message} />
        );
      }
      return item.grouped ? (
        <FollowUpMessage continued={continued} message={item.message} />
      ) : (
        <StreamMessage continued={continued} message={item.message} />
      );
    }
  }
}

const channelName = (conversation: Conversation) =>
  conversation.kind === "channel" || conversation.kind === "private"
    ? conversation.name
    : null;

const BACKFILL_RECHECK_MS = 10_000;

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

const NO_PENDING: PendingEntries = new Map();

export function MessageStream({
  backfilling,
  conversation,
  footer,
  hasOlder,
  historyCut,
  intro,
  items,
  loading = false,
  older,
  onCaughtUpChange,
  pending = NO_PENDING,
  provider,
  targetMessage,
}: {
  readonly targetMessage?: string;
  readonly backfilling: boolean;
  readonly conversation: Conversation;
  readonly footer?: ReactNode;
  readonly hasOlder: boolean;
  readonly historyCut: boolean;
  readonly intro: ReactNode;
  readonly items: readonly StreamItem[];
  readonly loading?: boolean;
  readonly older: OlderMessages;
  readonly onCaughtUpChange?: (caughtUp: boolean) => void;
  readonly pending?: PendingEntries;
  readonly provider: string | null;
}) {
  const channel = channelName(conversation);
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [atBottom, setAtBottom] = useState(true);
  const stick = useStickToBottom({
    content,
    loading,
    onBottomChange: setAtBottom,
    onNearTop: hasOlder ? older.load : undefined,
    resetKey: `${conversation.id}:${targetMessage ?? "latest"}`,
    targetMessage,
    scroller,
  });
  const [place, setPlace] = useState<LinePlace>("none");
  const [seenUnread, setSeenUnread] = useState<string | null>(null);
  const value = useMessageActions();
  const unread = unreadOf(items);
  const firstUnreadId = unread?.first.id ?? null;
  const unreadSeen = firstUnreadId === null || seenUnread === firstUnreadId;
  const caughtUp = atBottom && unreadSeen;
  const track = (element: HTMLElement | null) => {
    const next = linePlace(element);
    setPlace(next);
    if (next === "visible" && firstUnreadId !== null) {
      setSeenUnread(firstUnreadId);
    }
  };
  const trackLine = useEffectEvent(() => track(scroller.current));
  const recheckOlder = useEffectEvent(() => older.load());
  useLayoutEffect(() => {
    trackLine();
  }, [firstUnreadId]);
  useEffect(() => {
    onCaughtUpChange?.(caughtUp);
  }, [caughtUp, onCaughtUpChange]);
  useEffect(() => {
    if (!backfilling) {
      return;
    }
    recheckOlder();
    const timer = setInterval(recheckOlder, BACKFILL_RECHECK_MS);
    return () => clearInterval(timer);
  }, [backfilling]);
  const jump = unread !== null && place === "above" && !unreadSeen;
  const markRead = () => {
    if (unread !== null) {
      value?.actions.markRead({
        conversationId: conversation.id,
        messageId: unread.last.id,
        threadRootId: null,
      });
    }
  };
  useEscapeToMarkRead(jump ? markRead : null);
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      {jump && unread !== null ? (
        <JumpToUnread
          count={unread.count}
          onJump={() =>
            scroller.current
              ?.querySelector("[data-new-line]")
              ?.scrollIntoView({ block: "center" })
          }
          onMarkRead={markRead}
          since={unread.since}
        />
      ) : null}
      <div
        className="flex min-h-0 flex-1 flex-col overflow-y-auto [scrollbar-gutter:stable]"
        onScroll={(event) => {
          stick.onScroll();
          track(event.currentTarget);
        }}
        ref={scroller}
      >
        <div
          className={cn(
            "flex min-h-full shrink-0 flex-col justify-end",
            footer ? null : "pb-1"
          )}
          ref={content}
        >
          {loading ? (
            <MessageLoading />
          ) : (
            <HistoryEdge
              backfilling={backfilling}
              hasOlder={hasOlder}
              historyCut={historyCut}
              intro={channel === null || items.length === 0 ? intro : null}
              older={older}
              provider={provider}
            />
          )}
          {items.map((item, index) => (
            <Row
              channel={channel}
              continued={continues(items[index + 1])}
              conversation={conversation}
              item={item}
              key={item.key}
              pending={pending}
            />
          ))}
          {footer ? (
            <div className="sticky bottom-0 z-10 mt-1 bg-[linear-gradient(to_top,var(--color-panel)_34px,transparent_34px)]">
              {footer}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
