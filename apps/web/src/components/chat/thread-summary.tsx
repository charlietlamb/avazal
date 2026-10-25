import type { ChatMessage } from "@avazal/schema/chat-message";
import { memberSpeaker } from "@/chat/chat-directory";
import { agoLabel } from "@/chat/chat-time";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ChatLink } from "@/components/chat/chat-link";

const MAX_FACES = 3;

export function ThreadSummary({ message }: { readonly message: ChatMessage }) {
  const { members, now } = useChatDirectory();
  const thread = message.thread;
  if (thread === null || thread.replyCount === 0) {
    return null;
  }
  return (
    <ChatLink
      className="flex h-5 w-fit items-center gap-1.5 rounded-sm text-xs outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/30"
      to={{
        kind: "conversation",
        conversationId: message.conversationId,
        threadId: thread.rootId,
      }}
    >
      <span className="flex items-center gap-0.5">
        {thread.replyMemberIds.slice(0, MAX_FACES).map((memberId) => (
          <ChatAvatar
            key={memberId}
            size="xs"
            speaker={memberSpeaker(members, memberId)}
          />
        ))}
      </span>
      <span className="font-medium text-ink">
        {thread.replyCount === 1 ? "1 reply" : `${thread.replyCount} replies`}
      </span>
      {thread.latestReplyAt === null ? null : (
        <span className="text-ink-subtle">
          Last reply {agoLabel(thread.latestReplyAt, now)}
        </span>
      )}
    </ChatLink>
  );
}
