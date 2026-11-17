import type { Conversation } from "@avazal/schema/chat/chat";
import { cn } from "@avazal/ui/lib/utils";
import { externalOrgsOf, orgsById } from "@/chat/channels/channel-admin";
import { useConversationMembers } from "@/chat/directory/conversation-members";
import { ConversationIcon } from "@/components/chat/conversation/conversation-icon";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { OrgIcon } from "@/components/chat/workspace/org-badge";

export function ConversationMark({
  className,
  conversation,
}: {
  readonly className?: string;
  readonly conversation: Conversation;
}) {
  const { orgs } = useChatDirectory();
  const { listed } = useConversationMembers(conversation);
  const [org = null] = externalOrgsOf(listed, orgsById(orgs));
  return org === null ? (
    <ConversationIcon
      className={cn("shrink-0", className)}
      conversation={conversation}
    />
  ) : (
    <OrgIcon
      className={cn("shrink-0 rounded-xs text-4xs leading-2.5", className)}
      org={org}
    />
  );
}
