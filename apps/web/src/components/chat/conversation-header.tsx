import type { Conversation, Presence } from "@avazal/schema/chat";
import type { ExternalId } from "@avazal/schema/chat-ids";
import { iconButtonVariants } from "@avazal/ui/lib/icon-button-variants";
import { externalOrg, orgsById } from "@/chat/channel-admin";
import {
  conversationTitle,
  firstName,
  memberSpeaker,
  type Speaker,
} from "@/chat/chat-directory";
import { chatClock } from "@/chat/chat-time";
import { shortcodeText } from "@/chat/emoji";
import { presenceNotes } from "@/chat/realtime-model";
import { useConversationMuted } from "@/chat/use-conversation-muted";
import { useLivePresence } from "@/chat/use-realtime";
import { AppBadge } from "@/components/chat/app-badge";
import { AvatarStack } from "@/components/chat/avatar-stack";
import { ChannelHeader } from "@/components/chat/channel-header";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ConversationBar } from "@/components/chat/conversation-bar";
import { ConversationTitle } from "@/components/chat/conversation-title";
import { ConversationTopic } from "@/components/chat/conversation-topic";
import { DotSeparator } from "@/components/chat/dot-separator";
import { GroupConversationMenu } from "@/components/chat/group-conversation-menu";
import { OrgBadge } from "@/components/chat/org-badge";
import { PresenceAvatar } from "@/components/chat/presence-avatar";
import { TitleChip } from "@/components/chat/title-chip";

function PersonNote({
  memberId,
  presence,
}: {
  readonly memberId: ExternalId;
  readonly presence: Presence | null;
}) {
  const { members, now } = useChatDirectory();
  const member = members.get(memberId);
  const status = member?.status
    ? [
        member.status.emoji ? shortcodeText(member.status.emoji) : null,
        member.status.text,
      ]
        .filter(Boolean)
        .join(" ")
    : null;
  const parts = [
    status,
    ...presenceNotes(presence, now),
    member?.timeZone ? `${chatClock(now, member.timeZone)} local` : null,
  ].filter((part): part is string => Boolean(part));
  return (
    <ConversationTopic>
      {parts.map((part, index) => (
        <span key={part}>
          {index === 0 ? null : (
            <DotSeparator className="mx-1.5 inline-block align-middle" />
          )}
          {part}
        </span>
      ))}
    </ConversationTopic>
  );
}

function LivePersonNote({ memberId }: { readonly memberId: ExternalId }) {
  return (
    <PersonNote memberId={memberId} presence={useLivePresence(memberId)} />
  );
}

function LivePresenceAvatar({
  memberId,
  speaker,
}: {
  readonly memberId: ExternalId | null;
  readonly speaker: Speaker;
}) {
  return (
    <PresenceAvatar
      presence={useLivePresence(memberId)}
      size="sm"
      speaker={speaker}
    />
  );
}

export function ConversationHeader({
  conversation,
  memberCount,
  memberIds,
}: {
  readonly conversation: Conversation;
  readonly memberCount: number | null;
  readonly memberIds: readonly ExternalId[];
}) {
  const { me, members, orgs } = useChatDirectory();
  const title = conversationTitle(conversation, members);
  const muted = useConversationMuted(conversation.id);
  switch (conversation.kind) {
    case "dm":
    case "self": {
      const memberId = conversation.dmMemberId ?? me;
      if (memberId === null) {
        return (
          <ConversationBar source={{ name: title, to: conversation.id }}>
            <ConversationTitle>{title}</ConversationTitle>
          </ConversationBar>
        );
      }
      const speaker = memberSpeaker(members, memberId);
      const org = externalOrg(members.get(memberId), orgsById(orgs));
      return (
        <ConversationBar
          bell={!speaker.isApp && conversation.kind === "dm"}
          muted={muted}
          source={{ name: title, to: conversation.id }}
        >
          <ConversationTitle
            className="gap-2"
            leading={
              <LivePresenceAvatar memberId={memberId} speaker={speaker} />
            }
            trailing={
              <>
                {speaker.isApp ? <AppBadge /> : null}
                {conversation.kind === "self" ? (
                  <TitleChip size="sm">you</TitleChip>
                ) : null}
                {org === null ? null : <OrgBadge org={org} />}
              </>
            }
          >
            {title}
          </ConversationTitle>
          {conversation.kind === "self" ? (
            <ConversationTopic>
              Notes, drafts and links for yourself
            </ConversationTopic>
          ) : (
            <LivePersonNote memberId={memberId} />
          )}
        </ConversationBar>
      );
    }
    case "group": {
      const faces = memberIds.filter((id) => id !== me).slice(0, 3);
      return (
        <ConversationBar
          more={
            <GroupConversationMenu
              conversation={conversation}
              triggerClassName={iconButtonVariants({
                size: "lg",
                variant: "toolbar",
              })}
            />
          }
          muted={muted}
          source={{ name: title, to: conversation.id }}
        >
          <ConversationTitle
            className="gap-2"
            leading={
              <AvatarStack>
                {faces.map((id) => (
                  <ChatAvatar
                    key={id}
                    size="sm"
                    speaker={memberSpeaker(members, id)}
                  />
                ))}
              </AvatarStack>
            }
          >
            {conversation.name ??
              faces.map((id) => firstName(members, id)).join(", ")}
          </ConversationTitle>
          <ConversationTopic>
            {conversation.topic ?? conversation.purpose}
          </ConversationTopic>
        </ConversationBar>
      );
    }
    default:
      return (
        <ChannelHeader
          conversation={conversation}
          memberCount={memberCount}
          memberIds={memberIds}
        />
      );
  }
}
