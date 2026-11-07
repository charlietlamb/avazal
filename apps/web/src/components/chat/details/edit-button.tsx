import type { Conversation } from "@avazal/schema/chat/chat";
import { Button } from "@avazal/ui/components/buttons/button";
import {
  type EditField,
  openChannelDialog,
} from "@/chat/channels/channel-dialogs";

export function EditButton({
  conversation,
  field,
}: {
  readonly conversation: Conversation;
  readonly field: EditField;
}) {
  return (
    <Button
      className="font-medium text-ink"
      disabled={conversation.archived}
      onClick={() => openChannelDialog({ kind: "edit", conversation, field })}
      size="mail-sm"
      variant="line"
    >
      Edit
    </Button>
  );
}
