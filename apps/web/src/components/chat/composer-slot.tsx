import type { Conversation } from "@avazal/schema/chat";
import type { ExternalId } from "@avazal/schema/chat-ids";
import { cn } from "@avazal/ui/lib/utils";
import { ChatComposer } from "@/components/chat/chat-composer";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ArchiveIcon, LockIcon } from "@/components/chat/chat-icons";
import { ComposerNotice } from "@/components/chat/composer-notice";
import { ReconnectComposerNotice } from "@/components/chat/reconnect-composer-notice";
import { UnarchiveButton } from "@/components/chat/unarchive-button";

export function ComposerSlot({
  className,
  conversation,
  onEditLast,
  placeholder,
  threadRootId = null,
}: {
  readonly className?: string;
  readonly conversation: Conversation;
  readonly onEditLast?: () => void;
  readonly placeholder: string;
  readonly threadRootId?: ExternalId | null;
}) {
  const { sendingPaused } = useChatDirectory();
  if (sendingPaused) {
    return <ReconnectComposerNotice className={className} />;
  }
  if (conversation.archived) {
    return (
      <div className={cn("shrink-0 pb-6", className)}>
        <ComposerNotice
          action={<UnarchiveButton conversation={conversation} />}
          detail="You can read and search it. Nobody can post."
          icon={ArchiveIcon}
          title={`#${conversation.name ?? "channel"} was archived`}
        />
      </div>
    );
  }
  if (conversation.readOnly || conversation.postingRestricted) {
    return (
      <div className={cn("shrink-0 pb-6", className)}>
        <ComposerNotice
          detail="You can still react and reply in threads."
          icon={LockIcon}
          title={`Only admins can post in #${conversation.name ?? "channel"}`}
        />
      </div>
    );
  }
  return (
    <ChatComposer
      className={className}
      conversation={conversation}
      key={`${conversation.id}:${threadRootId ?? ""}`}
      onEditLast={onEditLast}
      placeholder={placeholder}
      threadRootId={threadRootId}
    />
  );
}
