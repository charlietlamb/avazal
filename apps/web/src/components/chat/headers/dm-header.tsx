import { Badge } from "@avazal/ui/components/badge/badge";
import { externalOrg, orgsById } from "@/chat/channel-admin";
import { conversationTitle, memberSpeaker } from "@/chat/chat-directory";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ConversationBar } from "@/components/chat/conversation-bar";
import type { ConversationHeaderProps } from "@/components/chat/headers/header-props";
import { LivePresenceAvatar } from "@/components/chat/headers/live-presence-avatar";
import { PersonNote } from "@/components/chat/headers/person-note";
import { UntitledHeader } from "@/components/chat/headers/untitled-header";
import { OrgBadge } from "@/components/chat/org-badge";

export function DmHeader({ conversation }: ConversationHeaderProps) {
  const { me, members, orgs } = useChatDirectory();
  const memberId = conversation.dmMemberId ?? me;
  if (memberId === null) {
    return <UntitledHeader conversation={conversation} />;
  }
  const title = conversationTitle(conversation, members);
  const speaker = memberSpeaker(members, memberId);
  const org = externalOrg(members.get(memberId), orgsById(orgs));
  return (
    <ConversationBar source={{ name: title, to: conversation.id }}>
      <ConversationBar.Title className="gap-2">
        <LivePresenceAvatar memberId={memberId} speaker={speaker} />
        <ConversationBar.Name>{title}</ConversationBar.Name>
        {speaker.isApp ? <Badge variant="app">APP</Badge> : null}
        {org === null ? null : <OrgBadge org={org} />}
      </ConversationBar.Title>
      <PersonNote memberId={memberId} />
      {speaker.isApp ? null : (
        <ConversationBar.Bell conversationId={conversation.id} />
      )}
      <ConversationBar.More />
    </ConversationBar>
  );
}
