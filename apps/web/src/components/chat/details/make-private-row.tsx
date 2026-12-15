import type { Conversation } from "@avazal/schema/chat/chat";
import { openChannelDialog } from "@/chat/channels/channel-dialogs";
import { forbiddenReason, useOperation } from "@/chat/data/use-operation";
import { LockIcon } from "@/components/chat/chat-icons";
import { DetailsActionRow } from "@/components/chat/details/details-action-row";
import { LinkOutRow } from "@/components/chat/details/link-out-row";

const LABEL = "Change to a private channel";

export function MakePrivateRow({
  conversation,
}: {
  readonly conversation: Conversation;
}) {
  const availability = useOperation("makePrivate");
  if (availability._tag !== "Available") {
    return (
      <LinkOutRow
        blocked={forbiddenReason(availability)}
        conversationId={conversation.id}
        icon={<LockIcon />}
      >
        {LABEL}
      </LinkOutRow>
    );
  }
  return (
    <DetailsActionRow
      icon={<LockIcon />}
      render={
        <button
          onClick={() =>
            openChannelDialog({ kind: "make-private", conversation })
          }
          type="button"
        />
      }
    >
      {LABEL}
    </DetailsActionRow>
  );
}
