import { Badge } from "@avazal/ui/components/badge/badge";
import { externalOrgsOf, orgsById } from "@/chat/channels/channel-admin";
import { conversationTitle } from "@/chat/directory/chat-directory";
import { ConversationMenu } from "@/components/chat/channels/menus/conversation-menu";
import { PendingIcon } from "@/components/chat/chat-icons";
import { ChannelKindIcon } from "@/components/chat/conversation/conversation-icon";
import { ConversationBar } from "@/components/chat/conversation-bar/conversation-bar";
import { CONVERSATION_BAR_BUTTON } from "@/components/chat/conversation-bar/conversation-bar-button";
import type { ConversationHeaderProps } from "@/components/chat/headers/header-props";
import { HuddleChip } from "@/components/chat/huddles/huddle-chip";
import { MemberStack } from "@/components/chat/members/member-stack";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { OrgBadge } from "@/components/chat/workspace/org-badge";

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
          <ChannelKindIcon conversation={conversation} />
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
          <OrgBadge
            className="@max-sm/conversation-bar:hidden min-w-0 shrink"
            key={org.externalId}
            org={org}
          />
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
      <ConversationBar.Source />
      <ConversationMenu
        conversation={conversation}
        triggerClassName={CONVERSATION_BAR_BUTTON}
      />
    </ConversationBar>
  );
}
