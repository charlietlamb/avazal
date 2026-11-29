import type { SidebarRow } from "@avazal/schema/chat/api/read";
import { channelExternalOrgs, type Orgs } from "@/chat/channels/channel-admin";
import type { Speaker } from "@/chat/directory/chat-directory";
import { ConversationIcon } from "@/components/chat/conversation/conversation-icon";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { OrgIcon } from "@/components/chat/workspace/org-badge";

export function ConversationMark({
  orgs,
  row,
  speaker,
}: {
  readonly orgs: Orgs;
  readonly row: SidebarRow;
  readonly speaker: Speaker | null;
}) {
  if (speaker !== null) {
    return <ChatAvatar size="xs" speaker={speaker} />;
  }
  const org = channelExternalOrgs(row, orgs)[0];
  if (org !== undefined) {
    return (
      <OrgIcon
        className="size-3.75 shrink-0 rounded-xs text-4xs leading-2.5"
        org={org}
      />
    );
  }
  return (
    <ConversationIcon
      className="size-3.75 shrink-0 text-icon group-data-[selected=true]/command-item:text-ink-secondary"
      conversation={row.conversation}
    />
  );
}
