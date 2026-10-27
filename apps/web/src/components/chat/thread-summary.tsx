import type { ChatMessage } from "@avazal/schema/chat-message";
import { memberSpeaker } from "@/chat/chat-directory";
import { replyStamp } from "@/chat/chat-time";
import { AvatarStack } from "@/components/chat/avatar-stack";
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
      <AvatarStack>
        {thread.replyMemberIds.slice(0, MAX_FACES).map((memberId) => (
          <MemberLink
            className="flex"
            key={memberId}
            label={`Open ${memberSpeaker(members, memberId).name}'s profile`}
            memberId={memberId}
          >
            <ChatAvatar
              className="size-5 rounded-item"
              size="sm"
              speaker={memberSpeaker(members, memberId)}
            />
          </MemberLink>
        ))}
      </AvatarStack>
      <ChatLink
        className="flex items-center gap-1.5 rounded-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/30"
        to={{
          kind: "conversation",
          conversationId: message.conversationId,
          threadId: thread.rootId,
        }}
      >
        <span className="font-semibold text-ink-menu text-label leading-4">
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
