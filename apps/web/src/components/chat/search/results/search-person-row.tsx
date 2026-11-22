import type { Member } from "@avazal/schema/chat/chat";
import { List } from "@avazal/ui/components/list/list";
import { clock12 } from "@avazal/ui/lib/time/time-label";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { type Members, memberSpeaker } from "@/chat/directory/chat-directory";
import { profileSearch } from "@/chat/search/chat-search-patches";
import { NAME_LANE, PLACE_LANE } from "@/components/chat/list-lanes";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { HighlightedText } from "@/components/chat/search/results/highlighted-text";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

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
    <List.Row value={member.externalId}>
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
