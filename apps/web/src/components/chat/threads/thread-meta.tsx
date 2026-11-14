import type { Conversation } from "@avazal/schema/chat/chat";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { plural } from "@avazal/ui/lib/text/plural";
import { ThreadFollowButton } from "@/components/chat/threads/thread-follow-button";

export function ThreadMeta({
  conversation,
  root,
}: {
  readonly conversation: Conversation;
  readonly root: ChatMessage;
}) {
  const thread = root.thread;
  if (thread === null || thread.replyCount === 0) {
    return null;
  }
  return (
    <div className="flex h-9 shrink-0 items-center gap-2 pr-3.5 pb-1.5 pl-4.5">
      <span className="min-w-0 flex-1 truncate text-ink-muted text-label tabular-nums leading-4">
        {plural(thread.replyCount, "reply", "replies")} ·{" "}
        {plural(thread.replyMemberIds.length, "person", "people")}
      </span>
      <ThreadFollowButton conversation={conversation} root={root} />
    </div>
  );
}
