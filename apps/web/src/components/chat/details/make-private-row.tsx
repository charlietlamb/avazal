import type { Conversation } from "@avazal/schema/chat/chat";
import { cn } from "@avazal/ui/lib/utils";
import { openChannelDialog } from "@/chat/channels/channel-dialogs";
import { forbiddenReason, useOperation } from "@/chat/data/use-operation";
import { LockIcon } from "@/components/chat/chat-icons";
import { ACTION_ROW } from "@/components/chat/details/action-row-class";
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
    <button
      className={cn(ACTION_ROW, "text-ink-body [&_svg]:text-icon")}
      onClick={() => openChannelDialog({ kind: "make-private", conversation })}
      type="button"
    >
      <LockIcon />
      <span className="flex-1">{LABEL}</span>
    </button>
  );
}
