import type { ChatOrg, Conversation } from "@avazal/schema/chat/chat";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { DialogTitle } from "@avazal/ui/components/ui/dialog/dialog";
import { LinkOutNote } from "@/components/chat/channels/link-out-note";
import { HeadphonesIcon } from "@/components/chat/chat-icons";
import { ConversationIcon } from "@/components/chat/conversation/conversation-icon";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { OrgIcon } from "@/components/chat/workspace/org-badge";

export function DetailsHeader({
  conversation,
  onClose,
  org,
}: {
  readonly conversation: Conversation;
  readonly onClose: () => void;
  readonly org: ChatOrg | null;
}) {
  const { capabilities } = useChatDirectory();
  return (
    <div className="flex items-center gap-2 px-5 pt-4.5 pb-3">
      {org === null ? (
        <ConversationIcon
          className="size-3.75 shrink-0 text-ink-secondary"
          conversation={conversation}
        />
      ) : (
        <OrgIcon
          className="size-4 shrink-0 rounded-xs text-4xs leading-2.5"
          org={org}
        />
      )}
      <DialogTitle className="min-w-0 flex-1 truncate font-semibold text-ink text-lead leading-6">
        {conversation.name}
      </DialogTitle>
      {capabilities?.huddles && capabilities.linkOut ? (
        <span className="flex h-7.5 items-center gap-1.5 rounded-sm px-2.5 shadow-line">
          <HeadphonesIcon className="size-3.25 text-icon" />
          <LinkOutNote className="text-ink" to={conversation.id}>
            Huddle
          </LinkOutNote>
        </span>
      ) : null}
      <DialogFrame.Close onClick={onClose} />
    </div>
  );
}
