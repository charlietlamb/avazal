import type { Conversation } from "@avazal/schema/chat/chat";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import {
  useSetFollowing,
  useSlackSession,
} from "@/chat/channels/use-slack-actions";

function SessionFollowButton({
  conversation,
  root,
  following,
  session,
}: {
  readonly conversation: Conversation;
  readonly following: boolean;
  readonly root: ChatMessage;
  readonly session: NonNullable<ReturnType<typeof useSlackSession>>;
}) {
  const { follow } = useSetFollowing(session);
  return (
    <button
      aria-pressed={following}
      className={cn(
        "flex h-6 shrink-0 items-center gap-1.5 rounded-xs px-1 font-medium text-xs leading-4 outline-none transition-surface",
        following
          ? "text-ink-secondary hover:text-ink"
          : "text-ink-muted hover:text-ink-secondary",
        FOCUS_RING
      )}
      onClick={() =>
        follow({
          conversationId: conversation.id,
          externalId: conversation.externalId,
          rootId: root.id,
          following: !following,
        })
      }
      title={following ? "Stop following thread" : "Follow thread"}
      type="button"
    >
      {following ? (
        <span
          aria-hidden="true"
          className="size-1.5 rounded-full bg-presence"
        />
      ) : null}
      {following ? "Following" : "Follow"}
    </button>
  );
}

/* Slack only keeps follows on threads that already have replies. */
export function ThreadFollowButton({
  conversation,
  root,
}: {
  readonly conversation: Conversation;
  readonly root: ChatMessage;
}) {
  const session = useSlackSession();
  if (
    session === null ||
    root.thread === null ||
    root.thread.replyCount === 0
  ) {
    return null;
  }
  return (
    <SessionFollowButton
      conversation={conversation}
      following={root.thread.following}
      root={root}
      session={session}
    />
  );
}
