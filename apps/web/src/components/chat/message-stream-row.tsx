import type { Conversation } from "@avazal/schema/chat";
import { Divider } from "@avazal/ui/components/divider";
import { memo } from "react";
import type { OutboxEntry } from "@/chat/composer/outbox";
import type { StreamItem } from "@/chat/stream-items";
import { MembershipRow } from "@/components/chat/membership-row";
import { DeletedMessage } from "@/components/chat/message/deleted-message";
import { FollowUpMessage } from "@/components/chat/message/follow-up-message";
import { STREAM_INSET } from "@/components/chat/message/message-inset";
import { StreamMessage } from "@/components/chat/message/stream-message";
import { OutboxMessage } from "@/components/chat/outbox-message";
import { SystemRow } from "@/components/chat/system-row";

interface RowProps {
  readonly channel: string | null;
  readonly continued: boolean;
  readonly conversation: Conversation;
  readonly item: StreamItem;
  readonly outgoing: OutboxEntry | undefined;
}

const sameItem = (before: StreamItem, after: StreamItem) => {
  if (before.kind === "message" && after.kind === "message") {
    return before.message === after.message && before.grouped === after.grouped;
  }
  if (before.kind === "members" && after.kind === "members") {
    return (
      before.messages.length === after.messages.length &&
      before.messages.every(
        (message, index) => message === after.messages[index]
      )
    );
  }
  if (before.kind === "new" && after.kind === "new") {
    return before.read === after.read;
  }
  if (before.kind === "day" && after.kind === "day") {
    return before.label === after.label;
  }
  return before.kind === after.kind;
};

const sameRow = (before: RowProps, after: RowProps) =>
  before.channel === after.channel &&
  before.continued === after.continued &&
  before.conversation === after.conversation &&
  before.outgoing === after.outgoing &&
  sameItem(before.item, after.item);

export const MessageStreamRow = memo(function MessageStreamRow({
  channel,
  continued,
  conversation,
  item,
  outgoing,
}: RowProps) {
  switch (item.kind) {
    case "day":
      return (
        <Divider data-day-divider="" variant="quiet">
          <Divider.Label>{item.label}</Divider.Label>
          <Divider.Rule />
        </Divider>
      );
    case "new":
      return item.read ? (
        <Divider
          aria-hidden
          className="opacity-0 transition-opacity duration-300"
          data-read-line=""
          variant="strong"
        >
          <Divider.Rule />
          <Divider.Label>New</Divider.Label>
          <Divider.Rule />
        </Divider>
      ) : (
        <Divider
          className="transition-opacity duration-300"
          data-new-line=""
          variant="strong"
        >
          <Divider.Rule />
          <Divider.Label>New</Divider.Label>
          <Divider.Rule />
        </Divider>
      );
    case "members":
      return <MembershipRow messages={item.messages} />;
    default: {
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
}, sameRow);
