import type { Conversation } from "@avazal/schema/chat";
import type { ReactNode } from "react";
import type { PendingEntries } from "@/chat/composer/use-pending-messages";
import type { StreamItem } from "@/chat/stream-items";
import { DayDivider } from "@/components/chat/day-divider";
import { MessageItem } from "@/components/chat/message-item";
import { NewLine } from "@/components/chat/new-line";
import { OutboxMessage } from "@/components/chat/outbox-message";
import { SystemRow } from "@/components/chat/system-row";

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
        <MessageItem message={item.message} />
      );
    }
  }
}

const channelName = (conversation: Conversation) =>
  conversation.kind === "channel" || conversation.kind === "private"
    ? conversation.name
    : null;

const NEAR_BOTTOM_PX = 48;
const NO_PENDING: PendingEntries = new Map();

export function MessageStream({
  conversation,
  intro,
  items,
  onBottomChange,
  pending = NO_PENDING,
}: {
  readonly conversation: Conversation;
  readonly intro: ReactNode;
  readonly items: readonly StreamItem[];
  readonly onBottomChange?: (atBottom: boolean) => void;
  readonly pending?: PendingEntries;
}) {
  const channel = channelName(conversation);
  return (
    <div
      className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto [scrollbar-gutter:stable]"
      onScroll={(event) =>
        onBottomChange?.(event.currentTarget.scrollTop > -NEAR_BOTTOM_PX)
      }
    >
      <div className="flex flex-col pb-1">
        {intro}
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
  );
}
