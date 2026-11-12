import type { Conversation } from "@avazal/schema/chat/chat";
import { cn } from "@avazal/ui/lib/utils";
import { openChannelDialog } from "@/chat/channels/channel-dialogs";
import type { SlackSession } from "@/chat/channels/use-slack-mutation";
import { LockIcon } from "@/components/chat/chat-icons";
import { ACTION_ROW } from "@/components/chat/details/action-row-class";
import { LinkOutRow } from "@/components/chat/details/link-out-row";

const LABEL = "Change to a private channel";

export function MakePrivateRow({
  conversation,
  session,
}: {
  readonly conversation: Conversation;
  readonly session: SlackSession | null;
}) {
  if (session === null) {
    return (
      <LinkOutRow conversationId={conversation.id} icon={<LockIcon />}>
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
