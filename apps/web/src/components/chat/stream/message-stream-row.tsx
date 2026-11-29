import type { Conversation } from "@avazal/schema/chat/chat";
import { Divider } from "@avazal/ui/components/divider/divider";
import { memo } from "react";
import type { OutboxEntry } from "@/chat/composer/outbox/outbox";
import type { StreamItem } from "@/chat/messages/stream-items";
import { MembershipRow } from "@/components/chat/members/membership-row";
import { DeletedMessage } from "@/components/chat/message/deleted-message";
import { STREAM_INSET } from "@/components/chat/message/layout/message-inset";
import { StreamMessage } from "@/components/chat/message/stream-message";
import { FollowUpMessage } from "@/components/chat/message/threads/follow-up-message";
import { OutboxMessage } from "@/components/chat/stream/outbox/outbox-message";
import { SystemRow } from "@/components/chat/stream/system/system-row";
import { equalDeep } from "@/lib/equal-deep";

interface RowProps {
  readonly channel: string | null;
  readonly continued: boolean;
  readonly conversation: Conversation;
  readonly item: StreamItem;
  readonly outgoing: OutboxEntry | undefined;
}

const sameRow = (before: RowProps, after: RowProps) =>
  before.channel === after.channel &&
  before.continued === after.continued &&
  before.outgoing === after.outgoing &&
  (after.outgoing === undefined ||
    before.conversation === after.conversation) &&
  equalDeep(before.item, after.item);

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
      return (
        <Divider
          data-new-line={item.read ? undefined : ""}
          data-read-line={item.read ? "" : undefined}
          variant="strong"
        >
          <Divider.Rule />
          <Divider.Label className="layout-end">New</Divider.Label>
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
