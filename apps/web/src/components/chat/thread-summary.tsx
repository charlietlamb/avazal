import type { ChatMessage } from "@avazal/schema/chat-message";
import { Avatar } from "@avazal/ui/components/avatar";
import { plural } from "@avazal/ui/lib/plural";
import { cn } from "@avazal/ui/lib/utils";
import { memberSpeaker } from "@/chat/chat-directory";
import { replyStamp } from "@/chat/chat-time";
import { usePendingThread } from "@/chat/composer/use-pending-thread";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ChevronRightIcon } from "@/components/chat/chat-icons";
import { ChatLink } from "@/components/chat/chat-link";

const MAX_FACES = 3;

const SLOT = "col-start-1 row-start-1 flex items-center gap-1";

export function ThreadSummary({ message }: { readonly message: ChatMessage }) {
  const { members, now } = useChatDirectory();
  const thread = usePendingThread(message);
  if (thread === null || thread.replyCount === 0) {
    return null;
  }
  return (
    <ChatLink
      className="group/thread -ml-1 flex h-5.5 w-full shrink-0 items-center gap-2 rounded-md pr-2 pl-1 outline-none hover:bg-alpha-4 hover:ring-1 hover:ring-border hover:ring-inset focus-visible:bg-alpha-4 focus-visible:ring-1 focus-visible:ring-border focus-visible:ring-inset"
      to={{
        kind: "conversation",
        conversationId: message.conversationId,
        threadId: thread.rootId,
      }}
    >
      <Avatar.Stack>
        {thread.replyMemberIds.slice(0, MAX_FACES).map((memberId) => (
          <ChatAvatar
            key={memberId}
            size="sm"
            speaker={memberSpeaker(members, memberId)}
          />
        ))}
      </Avatar.Stack>
      <span className="font-semibold text-ink-menu text-label tabular-nums leading-4">
        {plural(thread.replyCount, "reply", "replies")}
      </span>
      <span className="grid text-xs">
        <span
          className={cn(
            SLOT,
            "text-ink-muted group-hover/thread:invisible group-focus-visible/thread:invisible"
          )}
        >
          {thread.latestReplyAt === null
            ? null
            : `Last reply ${replyStamp(thread.latestReplyAt, now)}`}
        </span>
        <span
          className={cn(
            SLOT,
            "invisible text-ink-muted group-hover/thread:visible group-focus-visible/thread:visible"
          )}
        >
          View thread
          <ChevronRightIcon />
        </span>
      </span>
    </ChatLink>
  );
}
