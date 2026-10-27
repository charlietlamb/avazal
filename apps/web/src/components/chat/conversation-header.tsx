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
import { ChannelHeader } from "@/components/chat/channel-header";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { GroupConversationMenu } from "@/components/chat/group-conversation-menu";
import { HeaderBar, HeaderNote } from "@/components/chat/header-bar";
import { HEADER_ICON_BUTTON } from "@/components/chat/header-styles";
import { OrgLabel } from "@/components/chat/org-label";
import { PresenceAvatar } from "@/components/chat/presence-avatar";
import { SharedNotice } from "@/components/chat/shared-notice";

const TITLE = "truncate font-medium text-ink text-xs";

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
    <span className="flex min-w-0 flex-1 items-center gap-2 pl-1.5">
      <span className="min-w-0 truncate text-2xs text-ink-subtle leading-3.5">
        {parts.join(" · ")}
      </span>
      <Link
        className="flex h-4.5 shrink-0 items-center rounded-item px-1.5 font-medium text-2xs text-ink-muted leading-3.5 outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring/30"
        search={profileSearch(memberId)}
        to="."
      >
        View profile
      </Link>
    </span>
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
          <HeaderBar source={{ name: title, to: conversation.id }}>
            {title}
          </HeaderBar>
        );
      }
      const speaker = memberSpeaker(members, memberId);
      const org = externalOrg(members.get(memberId), orgsById(orgs));
      const watched = conversation.kind === "dm" ? memberId : null;
      return (
        <>
          <HeaderBar
            bell={!speaker.isApp}
            source={{ name: title, to: conversation.id }}
          >
            <span className="flex shrink-0 items-center gap-1.5">
              <LivePresenceAvatar memberId={watched} speaker={speaker} />
              <span className={TITLE}>{title}</span>
              {speaker.isApp ? <AppBadge /> : null}
              {conversation.kind === "self" ? (
                <span className="text-ink-faint text-xs">you</span>
              ) : null}
              {org === null ? null : <OrgLabel org={org} />}
            </span>
            {conversation.kind === "self" ? (
              <HeaderNote>Notes, drafts and links for yourself</HeaderNote>
            ) : (
              <LivePersonNote memberId={memberId} />
            )}
          </HeaderBar>
          <SharedNotice conversation={conversation} />
        </>
      );
    }
    case "group": {
      const faces = memberIds.filter((id) => id !== me).slice(0, 2);
      return (
        <HeaderBar
          more={
            <GroupConversationMenu
              conversation={conversation}
              triggerClassName={HEADER_ICON_BUTTON}
            />
          }
          source={{ name: title, to: conversation.id }}
        >
          <span className="flex shrink-0 items-center gap-1.5">
            <span className="flex -space-x-1">
              {faces.map((id) => (
                <ChatAvatar
                  className="ring-1 ring-panel"
                  key={id}
                  size="xs"
                  speaker={memberSpeaker(members, id)}
                />
              ))}
            </span>
            <span className={TITLE}>
              {conversation.name ??
                faces.map((id) => firstName(members, id)).join(", ")}
            </span>
          </span>
          <HeaderNote>
            {[
              memberCount === null ? null : `${memberCount} members`,
              conversation.topic ?? conversation.purpose,
            ]
              .filter(Boolean)
              .join(" · ")}
          </HeaderNote>
        </HeaderBar>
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
