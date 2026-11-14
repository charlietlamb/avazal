import type { ExternalId } from "@avazal/schema/chat/ids";
import { Avatar } from "@avazal/ui/components/avatar/avatar";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { memberSpeaker } from "@/chat/directory/chat-directory";
import { detailsSearch } from "@/chat/search/chat-search-patches";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

const FACES = 3;

export function MemberStack({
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
      className={cn(
        "flex @max-sm/conversation-bar:hidden h-7 shrink-0 items-center gap-1.5 rounded-control pr-2 @max-lg/conversation-bar:pl-2 pl-1 shadow-line outline-none hover:bg-alpha-4",
        FOCUS_RING
      )}
      search={detailsSearch("members")}
      to="."
    >
      <Avatar.Stack className="@max-lg/conversation-bar:hidden">
        {memberIds.slice(0, FACES).map((memberId) => (
          <ChatAvatar
            key={memberId}
            size="sm"
            speaker={memberSpeaker(members, memberId)}
          />
        ))}
      </Avatar.Stack>
      <span className="font-medium text-ink-secondary text-label tabular-nums leading-4">
        {memberCount}
      </span>
    </Link>
  );
}
