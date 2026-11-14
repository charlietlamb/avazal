import type { Conversation } from "@avazal/schema/chat/chat";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import {
  useSetFollowing,
  useSlackSession,
} from "@/chat/channels/use-slack-actions";
import { BellIcon, BellOffIcon } from "@/components/chat/chat-icons";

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
    <IconButton
      aria-label={following ? "Stop following thread" : "Follow thread"}
      aria-pressed={following}
      className="[&_svg]:size-3.5"
      onClick={() =>
        follow({
          conversationId: conversation.id,
          externalId: conversation.externalId,
          rootId: root.id,
          following: !following,
        })
      }
      size="lg"
      variant="toolbar"
    >
      {following ? <BellIcon /> : <BellOffIcon />}
    </IconButton>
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
