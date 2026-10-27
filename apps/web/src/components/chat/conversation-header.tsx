import type { Conversation, Presence } from "@avazal/schema/chat";
import type { ExternalId } from "@avazal/schema/chat-ids";
import { Link } from "@tanstack/react-router";
import { externalOrg, orgsById } from "@/chat/channel-admin";
import {
  conversationTitle,
  firstName,
  memberSpeaker,
  type Speaker,
} from "@/chat/chat-directory";
import { chatClock } from "@/chat/chat-time";
import { profileSearch } from "@/chat/chat-view";
import { shortcodeText } from "@/chat/emoji";
import { presenceLook, presenceNotes } from "@/chat/realtime-model";
import { useLivePresence } from "@/chat/use-realtime";
import { AppBadge } from "@/components/chat/app-badge";
import { AvatarStack } from "@/components/chat/avatar-stack";
import { ChannelHeader } from "@/components/chat/channel-header";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ConversationBar } from "@/components/chat/conversation-bar";
import { ConversationTitle } from "@/components/chat/conversation-title";
import { ConversationTopic } from "@/components/chat/conversation-topic";
import { GroupConversationMenu } from "@/components/chat/group-conversation-menu";
import { CONVERSATION_ICON_BUTTON } from "@/components/chat/header-styles";
import { OrgBadge } from "@/components/chat/org-badge";
import { PresenceAvatar } from "@/components/chat/presence-avatar";

function PersonNote({
  memberId,
  presence,
}: {
  readonly memberId: ExternalId;
  readonly presence: Presence | null;
}) {
  const { members, now } = useChatDirectory();
  const member = members.get(memberId);
  const parts = [
    presenceLook(presence, now)?.label ?? null,
    member?.timeZone ? `${chatClock(now, member.timeZone)} local time` : null,
    member?.status
      ? [
          member.status.emoji ? shortcodeText(member.status.emoji) : null,
          member.status.text,
        ]
          .filter(Boolean)
          .join(" ")
      : null,
    ...presenceNotes(presence, now),
  ].filter(Boolean);
  return (
    <>
      <ConversationTopic>{parts.join(" · ")}</ConversationTopic>
      <Link
        className="flex h-7 shrink-0 items-center rounded-control px-2 font-medium text-ink-muted text-xs outline-none hover:bg-alpha-4 hover:text-ink focus-visible:ring-2 focus-visible:ring-ring/30"
        search={profileSearch(memberId)}
        to="."
      >
        View profile
      </Link>
    </>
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
    <PresenceAvatar presence={useLivePresence(memberId)} speaker={speaker} />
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
      const watched = conversation.kind === "dm" ? memberId : null;
      return (
        <ConversationBar
          bell={!speaker.isApp && conversation.kind === "dm"}
          source={{ name: title, to: conversation.id }}
        >
          <ConversationTitle
            className="gap-2"
            leading={
              <LivePresenceAvatar memberId={watched} speaker={speaker} />
            }
            trailing={
              <>
                {speaker.isApp ? <AppBadge /> : null}
                {conversation.kind === "self" ? (
                  <span className="text-ink-faint text-xs">you</span>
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
              triggerClassName={CONVERSATION_ICON_BUTTON}
            />
          }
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
