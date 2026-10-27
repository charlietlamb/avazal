import type { Conversation } from "@avazal/schema/chat";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ArchivedNotice } from "@/components/chat/composer/notices/archived-notice";
import { PausedNotice } from "@/components/chat/composer/notices/paused-notice";
import { RestrictedNotice } from "@/components/chat/composer/notices/restricted-notice";

type Blocked = "paused" | "archived" | "restricted";

const blockedBy = (
  conversation: Conversation,
  sendingPaused: boolean
): Blocked | null => {
  if (sendingPaused) {
    return "paused";
  }
  if (conversation.archived) {
    return "archived";
  }
  return conversation.readOnly || conversation.postingRestricted
    ? "restricted"
    : null;
};

const NOTICE: Readonly<
  Record<Blocked, (props: { readonly conversation: Conversation }) => ReactNode>
> = {
  paused: PausedNotice,
  archived: ArchivedNotice,
  restricted: RestrictedNotice,
};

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
  const blocked = blockedBy(conversation, sendingPaused);
  const BlockedNotice = blocked === null ? null : NOTICE[blocked];
  return (
    <div className={cn("shrink-0", className)}>
      {BlockedNotice === null ? (
        children
      ) : (
        <div className="pt-3.5 pb-6" data-composer-notice={blocked}>
          <BlockedNotice conversation={conversation} />
        </div>
      )}
    </div>
  );
}
