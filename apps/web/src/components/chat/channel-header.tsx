import type { Conversation } from "@avazal/schema/chat";
import type { ExternalId } from "@avazal/schema/chat-ids";
import { externalOrgsOf, orgsById } from "@/chat/channel-admin";
import { conversationTitle } from "@/chat/chat-directory";
import { ConversationMenu } from "@/components/chat/channels/conversation-menu";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ConversationIcon } from "@/components/chat/conversation-icon";
import { HeaderBar, HeaderNote } from "@/components/chat/header-bar";
import { HEADER_ICON_BUTTON } from "@/components/chat/header-styles";
import { HuddleChip } from "@/components/chat/huddle-chip";
import { MemberCountButton } from "@/components/chat/member-count-button";
import { OrgBadge } from "@/components/chat/org-badge";
import { SharedNotice } from "@/components/chat/shared-notice";

const TITLE = "truncate font-medium text-ink text-xs";

export function ChannelHeader({
  conversation,
  memberCount,
  memberIds,
}: {
  readonly conversation: Conversation;
  readonly memberCount: number | null;
  readonly memberIds: readonly ExternalId[];
}) {
  const { members, orgs } = useChatDirectory();
  const external = externalOrgsOf(
    memberIds.map((id) => members.get(id)),
    orgsById(orgs)
  );
  return (
    <>
      <HeaderBar
        end={
          <>
            {memberCount === null ? null : (
              <MemberCountButton
                memberCount={memberCount}
                memberIds={memberIds}
              />
            )}
            {conversation.huddle === null ? null : (
              <HuddleChip
                conversation={conversation}
                huddle={conversation.huddle}
              />
            )}
          </>
        }
        more={
          <ConversationMenu
            conversation={conversation}
            triggerClassName={HEADER_ICON_BUTTON}
          />
        }
        source={{ name: `#${conversation.name}`, to: conversation.id }}
      >
        <span className="flex shrink-0 items-center gap-1.25">
          <ConversationIcon
            className="size-2.75 text-ink-secondary"
            conversation={conversation}
          />
          <span className={TITLE}>
            {conversationTitle(conversation, members)}
          </span>
          {external.map((org) => (
            <OrgBadge key={org.externalId} org={org} />
          ))}
        </span>
        <HeaderNote>{conversation.topic ?? conversation.purpose}</HeaderNote>
      </HeaderBar>
      <SharedNotice conversation={conversation} />
    </>
  );
}
