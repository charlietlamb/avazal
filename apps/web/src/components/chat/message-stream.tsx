import type { Conversation } from "@avazal/schema/chat";
import type { ReactNode } from "react";
import type { StreamItem } from "@/chat/stream-items";
import { DayDivider } from "@/components/chat/day-divider";
import { MessageItem } from "@/components/chat/message-item";
import { NewLine } from "@/components/chat/new-line";
import { SystemRow } from "@/components/chat/system-row";

function Row({
  channel,
  item,
}: {
  readonly channel: string | null;
  readonly item: StreamItem;
}) {
  switch (item.kind) {
    case "day":
      return <DayDivider label={item.label} />;
    case "new":
      return <NewLine />;
    default:
      return item.message.kind === "system" ? (
        <SystemRow channel={channel} message={item.message} />
      ) : (
        <MessageItem message={item.message} />
      );
  }
}

const channelName = (conversation: Conversation) =>
  conversation.kind === "channel" || conversation.kind === "private"
    ? conversation.name
    : null;

export function MessageStream({
  conversation,
  intro,
  items,
}: {
  readonly conversation: Conversation;
  readonly intro: ReactNode;
  readonly items: readonly StreamItem[];
}) {
  const channel = channelName(conversation);
  return (
    <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto [scrollbar-gutter:stable]">
      <div className="flex flex-col pb-1">
        {intro}
        {items.map((item) => (
          <Row channel={channel} item={item} key={item.key} />
        ))}
      </div>
    </div>
  );
}
