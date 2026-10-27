import { Badge } from "@avazal/ui/components/badge";
import { externalOrgsOf, orgsById } from "@/chat/channel-admin";
import { conversationTitle } from "@/chat/chat-directory";
import { ConversationMenu } from "@/components/chat/channels/conversation-menu";
import { useChatDirectory } from "@/components/chat/chat-context";
import { PendingIcon } from "@/components/chat/chat-icons";
import { ConversationBar } from "@/components/chat/conversation-bar";
import { CONVERSATION_BAR_BUTTON } from "@/components/chat/conversation-bar/conversation-bar-button";
import { ConversationIcon } from "@/components/chat/conversation-icon";
import type { ConversationHeaderProps } from "@/components/chat/headers/header-props";
import { HuddleChip } from "@/components/chat/huddle-chip";
import { MemberStack } from "@/components/chat/member-stack";
import { OrgBadge } from "@/components/chat/org-badge";

export function ChannelHeader({
  conversation,
  memberCount,
  memberIds,
}: ConversationHeaderProps) {
  const { members, orgs } = useChatDirectory();
  const external = externalOrgsOf(
    memberIds.map((id) => members.get(id)),
    orgsById(orgs)
  );
  const pending = conversation.shared === "pending";
  return (
    <ConversationBar
      source={{ name: `#${conversation.name}`, to: conversation.id }}
    >
      <ConversationBar.Title>
        {pending ? (
          <PendingIcon className="text-ink-muted!" />
        ) : (
          <ConversationIcon conversation={conversation} />
        )}
        <ConversationBar.Name>
          {conversationTitle(conversation, members)}
        </ConversationBar.Name>
        {pending ? (
          <Badge size="md" variant="chip">
            Pending
          </Badge>
        ) : null}
        {external.map((org) => (
          <OrgBadge key={org.externalId} org={org} />
        ))}
      </ConversationBar.Title>
      <ConversationBar.Topic>
        {conversation.topic ?? conversation.purpose}
      </ConversationBar.Topic>
      {conversation.huddle === null ? null : (
        <HuddleChip conversation={conversation} huddle={conversation.huddle} />
      )}
      {memberCount === null ? null : (
        <MemberStack memberCount={memberCount} memberIds={memberIds} />
      )}
      <ConversationBar.Bell conversationId={conversation.id} />
      <ConversationMenu
        conversation={conversation}
        triggerClassName={CONVERSATION_BAR_BUTTON}
      />
    </ConversationBar>
  );
}
