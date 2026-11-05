import { cn } from "@avazal/ui/lib/utils";
import { authorProfileId } from "@/chat/app-profile";
import { externalOrg, orgsById } from "@/chat/channel-admin";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { MemberLink } from "@/components/chat/member-link";
import { useMessage } from "@/components/chat/message/message-context";
import { OrgCorner } from "@/components/chat/org-corner";

const AVATAR = "mt-px rounded-item";

export function MessageAvatar({
  size = "message",
}: {
  readonly size?: "comment" | "message";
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
