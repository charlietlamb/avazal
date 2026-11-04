import { cn } from "@avazal/ui/lib/utils";
import { externalOrg, orgsById } from "@/chat/channel-admin";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { MemberLink } from "@/components/chat/member-link";
import { useMessage } from "@/components/chat/message/message-context";
import { OrgIcon } from "@/components/chat/org-badge";

const AVATAR = "mt-px rounded-item";

export function MessageAvatar({
  size = "message",
}: {
  readonly size?: "comment" | "message";
}) {
  const { meta, state } = useMessage();
  const { members, orgs } = useChatDirectory();
  const { author } = state.message;
  if (author._tag !== "Member") {
    return <ChatAvatar className={AVATAR} size={size} speaker={meta.speaker} />;
  }
  const org = externalOrg(members.get(author.memberId), orgsById(orgs));
  return (
    <MemberLink
      className={cn("relative h-fit shrink-0", AVATAR)}
      label={`Open ${meta.speaker.name}'s profile`}
      memberId={author.memberId}
    >
      <ChatAvatar size={size} speaker={meta.speaker} />
      {org === null ? null : (
        <span
          className="absolute -right-0.75 -bottom-0.75 flex"
          title={org.name}
        >
          <OrgIcon
            className="size-2.5 rounded-2xs text-badge leading-2 outline-[1.5px] outline-panel"
            org={org}
          />
        </span>
      )}
    </MemberLink>
  );
}
