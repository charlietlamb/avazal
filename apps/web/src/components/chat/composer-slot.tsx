import type { Conversation } from "@avazal/schema/chat";
import { cn } from "@avazal/ui/lib/utils";
import { ChatComposer } from "@/components/chat/chat-composer";
import { ArchiveIcon, LockIcon } from "@/components/chat/chat-icons";
import { ComposerNotice } from "@/components/chat/composer-notice";

export function ComposerSlot({
  className,
  conversation,
  placeholder,
}: {
  readonly className?: string;
  readonly conversation: Conversation;
  readonly placeholder: string;
}) {
  if (conversation.archived) {
    return (
      <div className={cn("shrink-0", className)}>
        <ComposerNotice
          detail="You can read and search it. Nobody can post."
          icon={ArchiveIcon}
          title={`#${conversation.name ?? "channel"} was archived`}
        />
      </div>
    );
  }
  if (conversation.readOnly || conversation.postingRestricted) {
    return (
      <div className={cn("shrink-0", className)}>
        <ComposerNotice
          detail="You can still react and reply in threads."
          icon={LockIcon}
          title={`Only admins can post in #${conversation.name ?? "channel"}`}
        />
      </div>
    );
  }
  return <ChatComposer className={className} placeholder={placeholder} />;
}
