import type { Conversation } from "@avazal/schema/chat";
import type { ExternalId } from "@avazal/schema/chat-ids";
import { externalOrgsOf, orgsById } from "@/chat/channel-admin";
import { conversationTitle } from "@/chat/chat-directory";
import { ConversationMenu } from "@/components/chat/channels/conversation-menu";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ConversationBar } from "@/components/chat/conversation-bar";
import { ConversationIcon } from "@/components/chat/conversation-icon";
import { ConversationTitle } from "@/components/chat/conversation-title";
import { ConversationTopic } from "@/components/chat/conversation-topic";
import { CONVERSATION_ICON_BUTTON } from "@/components/chat/header-styles";
import { HuddleChip } from "@/components/chat/huddle-chip";
import { MemberStack } from "@/components/chat/member-stack";
import { OrgBadge } from "@/components/chat/org-badge";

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
    <ConversationBar
      end={
        <>
          {conversation.huddle === null ? null : (
            <HuddleChip
              conversation={conversation}
              huddle={conversation.huddle}
            />
          )}
          {memberCount === null ? null : (
            <MemberStack memberCount={memberCount} memberIds={memberIds} />
          )}
        </>
      }
      more={
        <ConversationMenu
          conversation={conversation}
          triggerClassName={CONVERSATION_ICON_BUTTON}
        />
      }
      source={{ name: `#${conversation.name}`, to: conversation.id }}
    >
      <ConversationTitle
        leading={<ConversationIcon conversation={conversation} />}
        trailing={external.map((org) => (
          <OrgBadge key={org.externalId} org={org} />
        ))}
      >
        {conversationTitle(conversation, members)}
      </ConversationTitle>
      <ConversationTopic>
        {conversation.topic ?? conversation.purpose}
      </ConversationTopic>
    </ConversationBar>
  );
}
