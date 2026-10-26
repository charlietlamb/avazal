import type { ChatMessage } from "@avazal/schema/chat-message";
import { memberSpeaker } from "@/chat/chat-directory";
import { replyStamp } from "@/chat/chat-time";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ChatLink } from "@/components/chat/chat-link";
import { MemberLink } from "@/components/chat/member-link";

const MAX_FACES = 3;

export function ThreadSummary({ message }: { readonly message: ChatMessage }) {
  const { members, now } = useChatDirectory();
  const thread = message.thread;
  if (thread === null || thread.replyCount === 0) {
    return null;
  }
  return (
    <span className="flex h-6 w-fit items-center gap-2 text-xs">
      <span className="flex items-center gap-0.5">
        {thread.replyMemberIds.slice(0, MAX_FACES).map((memberId) => (
          <MemberLink
            className="rounded-tile"
            key={memberId}
            label={`Open ${memberSpeaker(members, memberId).name}'s profile`}
            memberId={memberId}
          >
            <ChatAvatar
              className="size-5"
              size="sm"
              speaker={memberSpeaker(members, memberId)}
            />
          </MemberLink>
        ))}
      </span>
      <ChatLink
        className="flex items-center gap-1.5 rounded-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/30"
        to={{
          kind: "conversation",
          conversationId: message.conversationId,
          threadId: thread.rootId,
        }}
      >
        <span className="font-semibold text-brand-text text-label">
          {thread.replyCount === 1 ? "1 reply" : `${thread.replyCount} replies`}
        </span>
        {thread.latestReplyAt === null ? null : (
          <span className="text-ink-subtle">
            Last reply {replyStamp(thread.latestReplyAt, now)}
          </span>
        )}
      </ChatLink>
    </span>
  );
}
