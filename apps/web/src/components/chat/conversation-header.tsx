import type { Conversation } from "@avazal/schema/chat";
import type { ExternalId } from "@avazal/schema/chat-ids";
import {
  conversationTitle,
  firstName,
  memberSpeaker,
} from "@/chat/chat-directory";
import { chatClock } from "@/chat/chat-time";
import { shortcodeText } from "@/chat/emoji";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ConversationIcon } from "@/components/chat/conversation-icon";
import { HeaderBar, HeaderNote } from "@/components/chat/header-bar";
import { HuddleChip } from "@/components/chat/huddle-chip";
import { PresenceAvatar } from "@/components/chat/presence-avatar";

const TITLE = "truncate font-medium text-ink text-xs";

function PersonNote({ memberId }: { readonly memberId: ExternalId }) {
  const { members, now } = useChatDirectory();
  const member = members.get(memberId);
  const parts = [
    member?.timeZone ? `${chatClock(now, member.timeZone)} local time` : null,
    member?.status
      ? [
          member.status.emoji ? shortcodeText(member.status.emoji) : null,
          member.status.text,
        ]
          .filter(Boolean)
          .join(" ")
      : null,
  ].filter(Boolean);
  return <HeaderNote>{parts.join(" · ")}</HeaderNote>;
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
  const { me, members } = useChatDirectory();
  const title = conversationTitle(conversation, members);
  switch (conversation.kind) {
    case "dm":
    case "self": {
      const memberId = conversation.dmMemberId ?? me;
      if (memberId === null) {
        return <HeaderBar>{title}</HeaderBar>;
      }
      const speaker = memberSpeaker(members, memberId);
      return (
        <HeaderBar>
          <span className="flex shrink-0 items-center gap-1.5">
            <PresenceAvatar active={false} speaker={speaker} />
            <span className={TITLE}>{title}</span>
            {conversation.kind === "self" ? (
              <span className="text-ink-faint text-xs">you</span>
            ) : null}
          </span>
          {conversation.kind === "self" ? (
            <HeaderNote>Notes, drafts and links for yourself</HeaderNote>
          ) : (
            <PersonNote memberId={memberId} />
          )}
        </HeaderBar>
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
        <HeaderBar
          end={
            conversation.huddle === null ? null : (
              <HuddleChip
                conversation={conversation}
                huddle={conversation.huddle}
              />
            )
          }
        >
          <span className="flex shrink-0 items-center gap-1.25">
            <ConversationIcon
              className="size-2.75 text-ink-secondary"
              conversation={conversation}
            />
            <span className={TITLE}>{title}</span>
          </span>
          <HeaderNote>{conversation.topic ?? conversation.purpose}</HeaderNote>
        </HeaderBar>
      );
  }
}
