import type { Conversation } from "@avazal/schema/chat/chat";
import {
  useSetMuted,
  useSlackSession,
} from "@/chat/channels/use-slack-actions";
import { BellOffIcon } from "@/components/chat/channels/channel-icons";
import { ChannelLinkItem } from "@/components/chat/channels/menus/channel-link-item";
import { ChannelMenuItem } from "@/components/chat/channels/menus/channel-menu-item";

function SessionMuteItem({
  conversation,
  muted,
  session,
}: {
  readonly conversation: Conversation;
  readonly muted: boolean;
  readonly session: NonNullable<ReturnType<typeof useSlackSession>>;
}) {
  const setMuted = useSetMuted(session);
  return (
    <ChannelMenuItem
      icon={<BellOffIcon />}
      label={muted ? "Unmute" : "Mute"}
      onClick={() =>
        setMuted({
          conversationId: conversation.id,
          externalId: conversation.externalId,
          muted: !muted,
        })
      }
    />
  );
}

export function MuteMenuItem({
  conversation,
  muted,
}: {
  readonly conversation: Conversation;
  readonly muted: boolean;
}) {
  const session = useSlackSession();
  return session === null ? (
    <ChannelLinkItem icon={<BellOffIcon />} label="Mute" to={conversation.id} />
  ) : (
    <SessionMuteItem
      conversation={conversation}
      muted={muted}
      session={session}
    />
  );
}
