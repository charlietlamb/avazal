import { cn } from "@avazal/ui/lib/utils";
import { externalOrg, orgsById } from "@/chat/channels/channel-admin";
import { authorProfileId } from "@/chat/workspace/app-profile";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { MemberLink } from "@/components/chat/members/member-link";
import { useMessage } from "@/components/chat/message/message-context";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { OrgCorner } from "@/components/chat/workspace/org-corner";

const AVATAR = "mt-px rounded-item";

export function MessageAvatar({
  size = "message",
}: {
  readonly size?: "sm" | "comment" | "message";
}) {
  const { meta, state } = useMessage();
  const { members, orgs } = useChatDirectory();
  const profileId = authorProfileId(state.message.author, members);
  if (profileId === null) {
    return <ChatAvatar className={AVATAR} size={size} speaker={meta.speaker} />;
  }
  const org = externalOrg(members.get(profileId), orgsById(orgs));
  return (
    <MemberLink
      className={cn("relative h-fit shrink-0", AVATAR)}
      label={`Open ${meta.speaker.name}'s profile`}
      memberId={profileId}
    >
      <ChatAvatar size={size} speaker={meta.speaker} />
      {org === null ? null : (
        <OrgCorner org={org} size="message" title={org.name} />
      )}
    </MemberLink>
  );
}
