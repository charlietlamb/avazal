import type { Conversation } from "@avazal/schema/chat";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import type { PendingEntries } from "@/chat/composer/use-pending-messages";
import type { StreamItem } from "@/chat/stream-items";
import type { OlderMessages } from "@/chat/use-older-messages";
import { DayDivider } from "@/components/chat/day-divider";
import { HistoryEdge } from "@/components/chat/history-edge";
import { JumpToUnread } from "@/components/chat/jump-to-unread";
import { useMessageActions } from "@/components/chat/message-actions-context";
import { MessageItem } from "@/components/chat/message-item";
import { NewLine } from "@/components/chat/new-line";
import { OutboxMessage } from "@/components/chat/outbox-message";
import { SystemRow } from "@/components/chat/system-row";
import { useStickToBottom } from "@/components/chat/use-stick-to-bottom";

function Row({
  channel,
  conversation,
  item,
  pending,
}: {
  readonly channel: string | null;
  readonly conversation: Conversation;
  readonly item: StreamItem;
  readonly pending: PendingEntries;
}) {
  switch (item.kind) {
    case "day":
      return <DayDivider label={item.label} />;
    case "new":
      return <NewLine />;
    default: {
      const outgoing = pending.get(item.message.id);
      if (outgoing !== undefined) {
        return (
          <OutboxMessage
            conversation={conversation}
            entry={outgoing}
            inset="stream"
            message={item.message}
          />
        );
      }
      return item.message.kind === "system" ? (
        <SystemRow channel={channel} message={item.message} />
      ) : (
        <MessageItem grouped={item.grouped} message={item.message} />
      );
    }
  }
}

const channelName = (conversation: Conversation) =>
  conversation.kind === "channel" || conversation.kind === "private"
    ? conversation.name
    : null;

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
    : { count: messages.length, last, since: first.sentAt };
};

const lineAbove = (scroller: HTMLElement | null) => {
  const line = scroller?.querySelector("[data-new-line]");
  if (scroller === null || line === null || line === undefined) {
    return false;
  }
  return (
    line.getBoundingClientRect().bottom < scroller.getBoundingClientRect().top
  );
};
const NO_PENDING: PendingEntries = new Map();

export function MessageStream({
  conversation,
  hasOlder,
  intro,
  items,
  older,
  onBottomChange,
  pending = NO_PENDING,
}: {
  readonly conversation: Conversation;
  readonly hasOlder: boolean;
  readonly intro: ReactNode;
  readonly items: readonly StreamItem[];
  readonly older: OlderMessages;
  readonly onBottomChange?: (atBottom: boolean) => void;
  readonly pending?: PendingEntries;
}) {
  const channel = channelName(conversation);
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const stick = useStickToBottom({
    content,
    onBottomChange,
    onNearTop: hasOlder ? older.load : undefined,
    resetKey: conversation.id,
    scroller,
  });
  const [above, setAbove] = useState(false);
  const value = useMessageActions();
  const unread = unreadOf(items);
  useLayoutEffect(() => {
    setAbove(unread !== null && lineAbove(scroller.current));
  }, [unread]);
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      {unread === null || !above ? null : (
        <JumpToUnread
          count={unread.count}
          onJump={() =>
            scroller.current
              ?.querySelector("[data-new-line]")
              ?.scrollIntoView({ block: "center" })
          }
          onMarkRead={() =>
            value?.actions.markRead({
              conversationId: conversation.id,
              messageId: unread.last.id,
              threadRootId: null,
            })
          }
          since={unread.since}
        />
      )}
      <div
        className="flex min-h-0 flex-1 flex-col overflow-y-auto [scrollbar-gutter:stable]"
        onScroll={(event) => {
          stick.onScroll();
          setAbove(unread !== null && lineAbove(event.currentTarget));
        }}
        ref={scroller}
      >
        <div className="mt-auto flex flex-col pb-1" ref={content}>
          <HistoryEdge
            hasOlder={hasOlder}
            intro={intro}
            loading={older.loading}
          />
          {items.map((item) => (
            <Row
              channel={channel}
              conversation={conversation}
              item={item}
              key={item.key}
              pending={pending}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
