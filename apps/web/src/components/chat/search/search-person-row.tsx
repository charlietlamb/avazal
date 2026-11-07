import type { Member } from "@avazal/schema/chat/chat";
import { List } from "@avazal/ui/components/list/list";
import { clock12 } from "@avazal/ui/lib/time/time-label";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { type Members, memberSpeaker } from "@/chat/chat-directory";
import { profileSearch } from "@/chat/chat-search-patches";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { NAME_LANE, PLACE_LANE } from "@/components/chat/list-lanes";
import { HighlightedText } from "@/components/chat/search/highlighted-text";

export function SearchPersonRow({
  member,
  members,
  terms,
}: {
  readonly member: Member;
  readonly members: Members;
  readonly terms: readonly string[];
}) {
  const { now } = useChatDirectory();
  return (
    <List.Row>
      <List.RowLink
        aria-label={`Open ${member.name}`}
        render={<Link search={profileSearch(member.externalId)} to="." />}
      />
      <ChatAvatar
        size="xs"
        speaker={memberSpeaker(members, member.externalId)}
      />
      <List.Lane className={cn(NAME_LANE, "text-ink-secondary")}>
        <span className="truncate">
          <HighlightedText terms={terms} text={member.name} />
        </span>
      </List.Lane>
      <List.Lane className={PLACE_LANE}>
        <span className="truncate">{member.title || "Person"}</span>
      </List.Lane>
      <List.Text className="text-ink-muted">
        {member.timeZone === null
          ? (member.displayName ?? member.name)
          : `${clock12(now, member.timeZone)} local time`}
      </List.Text>
    </List.Row>
  );
}
