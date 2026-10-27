import type { Conversation } from "@avazal/schema/chat";
import { DialogTitle } from "@avazal/ui/components/ui/dialog";
import { FOCUS_RING } from "@avazal/ui/lib/focus";
import { LinkOutNote } from "@/components/chat/channels/link-out-note";
import { useChatDirectory } from "@/components/chat/chat-context";
import { HeadphonesIcon } from "@/components/chat/chat-icons";
import { ConversationIcon } from "@/components/chat/conversation-icon";

export function DetailsHeader({
  conversation,
  onClose,
}: {
  readonly conversation: Conversation;
  readonly onClose: () => void;
}) {
  const { capabilities } = useChatDirectory();
  return (
    <div className="flex items-center gap-2 px-5 pt-4.5 pb-3">
      <ConversationIcon
        className="size-3.75 shrink-0 text-ink-secondary"
        conversation={conversation}
      />
      <DialogTitle className="min-w-0 flex-1 truncate font-semibold text-ink text-title">
        {conversation.name}
      </DialogTitle>
      {capabilities?.huddles && capabilities.linkOut ? (
        <span className="flex h-6.5 items-center gap-1.5 rounded-sm px-2.5 shadow-line">
          <HeadphonesIcon className="size-3.25 text-icon" />
          <LinkOutNote className="text-ink" to={conversation.id}>
            Huddle
          </LinkOutNote>
        </span>
      ) : null}
      <button
        aria-label="Close"
        className={`flex h-6.5 w-7 shrink-0 items-center justify-center rounded-sm text-base text-ink-faint outline-none hover:bg-alpha-4 hover:text-ink ${FOCUS_RING}`}
        onClick={onClose}
        type="button"
      >
        ×
      </button>
    </div>
  );
}
