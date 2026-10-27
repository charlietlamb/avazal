import type { Conversation } from "@avazal/schema/chat";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ArchiveIcon, LockIcon } from "@/components/chat/chat-icons";
import { ComposerNotice } from "@/components/chat/composer-notice";
import { ReconnectComposerNotice } from "@/components/chat/reconnect-composer-notice";
import { UnarchiveButton } from "@/components/chat/unarchive-button";

function SlotNotice({ conversation }: { readonly conversation: Conversation }) {
  const { sendingPaused } = useChatDirectory();
  if (sendingPaused) {
    return <ReconnectComposerNotice />;
  }
  if (conversation.archived) {
    return (
      <ComposerNotice
        action={<UnarchiveButton conversation={conversation} />}
        detail="You can read and search it. Nobody can post."
        icon={ArchiveIcon}
        title={`#${conversation.name ?? "channel"} was archived`}
      />
    );
  }
  if (conversation.readOnly || conversation.postingRestricted) {
    return (
      <ComposerNotice
        detail="You can still react and reply in threads."
        icon={LockIcon}
        title={`Only admins can post in #${conversation.name ?? "channel"}`}
      />
    );
  }
  return null;
}

const canPost = (conversation: Conversation, sendingPaused: boolean) =>
  !(
    sendingPaused ||
    conversation.archived ||
    conversation.readOnly ||
    conversation.postingRestricted
  );

export function ComposerSlot({
  children,
  className,
  conversation,
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly conversation: Conversation;
}) {
  const { sendingPaused } = useChatDirectory();
  return (
    <div className={cn("shrink-0", className)}>
      {canPost(conversation, sendingPaused) ? (
        children
      ) : (
        <div className="pb-6">
          <SlotNotice conversation={conversation} />
        </div>
      )}
    </div>
  );
}
