import type { Conversation } from "@avazal/schema/chat";
import type { ExternalId } from "@avazal/schema/chat-ids";
import { iconButtonVariants } from "@avazal/ui/lib/icon-button-variants";
import { externalOrgsOf, orgsById } from "@/chat/channel-admin";
import { conversationTitle } from "@/chat/chat-directory";
import { useConversationMuted } from "@/chat/use-conversation-muted";
import { ConversationMenu } from "@/components/chat/channels/conversation-menu";
import { useChatDirectory } from "@/components/chat/chat-context";
import { PendingIcon } from "@/components/chat/chat-icons";
import { ConversationBar } from "@/components/chat/conversation-bar";
import { ConversationIcon } from "@/components/chat/conversation-icon";
import { ConversationTitle } from "@/components/chat/conversation-title";
import { ConversationTopic } from "@/components/chat/conversation-topic";
import { HuddleChip } from "@/components/chat/huddle-chip";
import { MemberStack } from "@/components/chat/member-stack";
import { OrgBadge } from "@/components/chat/org-badge";
import { TitleChip } from "@/components/chat/title-chip";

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
  const muted = useConversationMuted(conversation.id);
  const pending = conversation.shared === "pending";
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
          triggerClassName={iconButtonVariants({
            size: "lg",
            variant: "toolbar",
          })}
        />
      }
      muted={muted}
      source={{ name: `#${conversation.name}`, to: conversation.id }}
    >
      <ConversationTitle
        leading={
          pending ? (
            <PendingIcon className="text-ink-muted!" />
          ) : (
            <ConversationIcon conversation={conversation} />
          )
        }
        trailing={
          <>
            {pending ? <TitleChip>Pending</TitleChip> : null}
            {external.map((org) => (
              <OrgBadge key={org.externalId} org={org} />
            ))}
          </>
        }
      >
        {conversationTitle(conversation, members)}
      </ConversationTitle>
      <ConversationTopic>
        {conversation.topic ?? conversation.purpose}
      </ConversationTopic>
    </ConversationBar>
  );
}
