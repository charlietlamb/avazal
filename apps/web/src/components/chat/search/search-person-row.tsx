import type { Member } from "@avazal/schema/chat";
import { Link } from "@tanstack/react-router";
import { type Members, memberSpeaker } from "@/chat/chat-directory";
import { chatClock } from "@/chat/chat-time";
import { profileSearch } from "@/chat/chat-view";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { SEARCH_CARD_ROW } from "@/components/chat/search/search-card";

const subtitleOf = (member: Member, now: Date) =>
  [
    member.title,
    member.timeZone === null
      ? null
      : `${chatClock(now, member.timeZone)} local time`,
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
    <Link
      className={SEARCH_CARD_ROW}
      search={profileSearch(member.externalId)}
      to="."
    >
      <ChatAvatar
        className="size-8 rounded-control text-label leading-5"
        speaker={memberSpeaker(members, member.externalId)}
      />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-medium text-ink text-label">
          {member.name}
        </span>
        <span className="truncate text-ink-faint text-xs leading-4">
          {subtitle === "" ? (member.displayName ?? member.name) : subtitle}
        </span>
      </span>
    </Link>
  );
}
