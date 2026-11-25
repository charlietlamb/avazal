import type { Conversation } from "@avazal/schema/chat/chat";
import { ArrowUpRightIcon } from "@phosphor-icons/react";
import type { Speaker } from "@/chat/directory/chat-directory";
import { sharedMessageTime } from "@/chat/messages/shared-message-content";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { useMessageRefSize } from "@/components/chat/message-ref/message-ref-context";
import { MessageRefPlace } from "@/components/chat/message-ref/message-ref-place";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function MessageRefHeader({
  conversation,
  inThread = false,
  openable,
  sentAt,
  speaker,
}: {
  readonly conversation: Conversation | undefined;
  readonly inThread?: boolean;
  readonly openable: boolean;
  readonly sentAt: Date | null;
  readonly speaker: Speaker | null;
}) {
  const { now } = useChatDirectory();
  const size = useMessageRefSize();
  return (
    <span className="flex h-5 min-w-0 items-center gap-1.5 text-label leading-5">
      {speaker === null ? null : (
        <>
          <ChatAvatar
            size={size === "compact" ? "xs" : "sm"}
            speaker={speaker}
          />
          <span className="ml-0.5 truncate font-medium text-ink">
            {speaker.name}
          </span>
        </>
      )}
      <span className="shrink-0 text-ink-faint">
        {inThread ? "in a thread in" : "in"}
      </span>
      <MessageRefPlace conversation={conversation} />
      {sentAt === null ? null : (
        <time
          className="ml-0.5 shrink-0 text-ink-faint text-xs leading-4"
          dateTime={sentAt.toISOString()}
        >
          {sharedMessageTime(sentAt, now)}
        </time>
      )}
      {openable ? (
        <ArrowUpRightIcon
          aria-hidden
          className="ml-auto size-3 shrink-0 text-ink-subtle transition-colors group-has-[>[data-ref-open]:hover]/ref:text-ink-muted"
          weight="bold"
        />
      ) : null}
    </span>
  );
}
