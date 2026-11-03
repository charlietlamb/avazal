import type { Conversation } from "@avazal/schema/chat";
import { Divider } from "@avazal/ui/components/divider";
import type { PendingEntries } from "@/chat/composer/use-pending-messages";
import type { StreamItem } from "@/chat/stream-items";
import { MembershipRow } from "@/components/chat/membership-row";
import { DeletedMessage } from "@/components/chat/message/deleted-message";
import { FollowUpMessage } from "@/components/chat/message/follow-up-message";
import { STREAM_INSET } from "@/components/chat/message/message-inset";
import { StreamMessage } from "@/components/chat/message/stream-message";
import { OutboxMessage } from "@/components/chat/outbox-message";
import { SystemRow } from "@/components/chat/system-row";

export function MessageStreamRow({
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
