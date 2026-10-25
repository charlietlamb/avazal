import type { ExternalId } from "@avazal/schema/chat-ids";
import { Link } from "@tanstack/react-router";
import { memberSpeaker } from "@/chat/chat-directory";
import { detailsSearch } from "@/chat/chat-view";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";

const FACES = 3;

export function MemberCountButton({
  memberCount,
  memberIds,
}: {
  readonly memberCount: number;
  readonly memberIds: readonly ExternalId[];
}) {
  const { members } = useChatDirectory();
  return (
    <Link
      aria-label={`${memberCount} members`}
      className="mr-1 flex h-6 shrink-0 items-center gap-1.5 rounded-tile px-1 outline-none hover:bg-alpha-4 focus-visible:ring-2 focus-visible:ring-ring/30"
      search={detailsSearch("members")}
      to="."
    >
      <span className="flex -space-x-1">
        {memberIds.slice(0, FACES).map((memberId) => (
          <ChatAvatar
            className="ring-2 ring-panel"
            key={memberId}
            speaker={memberSpeaker(members, memberId)}
          />
        ))}
      </span>
      <span className="text-ink-muted text-xs tabular-nums">{memberCount}</span>
    </Link>
  );
}
