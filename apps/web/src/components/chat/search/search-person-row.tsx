import type { Member } from "@avazal/schema/chat";
import { List } from "@avazal/ui/components/list";
import { clock12 } from "@avazal/ui/lib/time-label";
import { Link } from "@tanstack/react-router";
import { type Members, memberSpeaker } from "@/chat/chat-directory";
import { profileSearch } from "@/chat/chat-view";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";

const subtitleOf = (member: Member, now: Date) =>
  [
    member.title,
    member.timeZone === null
      ? null
      : `${clock12(now, member.timeZone)} local time`,
  ]
    .filter((part) => part !== null && part !== "")
    .join(" · ");

export function SearchPersonRow({
  member,
  members,
}: {
  readonly member: Member;
  readonly members: Members;
}) {
  const { now } = useChatDirectory();
  const subtitle = subtitleOf(member, now);
  return (
    <List.Row>
      <List.RowLink
        aria-label={`Open ${member.name}`}
        render={<Link search={profileSearch(member.externalId)} to="." />}
      />
      <ChatAvatar
        className="size-8 rounded-control text-label leading-5"
        speaker={memberSpeaker(members, member.externalId)}
      />
      <List.Content>
        <List.Title>{member.name}</List.Title>
        <List.Description>
          {subtitle === "" ? (member.displayName ?? member.name) : subtitle}
        </List.Description>
      </List.Content>
    </List.Row>
  );
}
