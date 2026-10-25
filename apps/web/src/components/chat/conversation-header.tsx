import type { Conversation, Presence } from "@avazal/schema/chat";
import type { ExternalId } from "@avazal/schema/chat-ids";
import { externalOrg, orgsById } from "@/chat/channel-admin";
import {
  conversationTitle,
  firstName,
  memberSpeaker,
  type Speaker,
} from "@/chat/chat-directory";
import { chatClock } from "@/chat/chat-time";
import { shortcodeText } from "@/chat/emoji";
import { presenceLook, presenceNotes } from "@/chat/realtime-model";
import { useLivePresence } from "@/chat/use-realtime";
import { ChannelHeader } from "@/components/chat/channel-header";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { HeaderBar, HeaderNote } from "@/components/chat/header-bar";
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
  return <HeaderNote>{parts.join(" · ")}</HeaderNote>;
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
        return <HeaderBar>{title}</HeaderBar>;
      }
      const speaker = memberSpeaker(members, memberId);
      const org = externalOrg(members.get(memberId), orgsById(orgs));
      const watched = conversation.kind === "dm" ? memberId : null;
      return (
        <>
          <HeaderBar>
            <span className="flex shrink-0 items-center gap-1.5">
              <LivePresenceAvatar memberId={watched} speaker={speaker} />
              <span className={TITLE}>{title}</span>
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
        <HeaderBar>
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
