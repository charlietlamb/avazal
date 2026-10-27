import type { ExternalId } from "@avazal/schema/chat-ids";
import { Link } from "@tanstack/react-router";
import { memberSpeaker } from "@/chat/chat-directory";
import { detailsSearch } from "@/chat/chat-view";
import { AvatarStack } from "@/components/chat/avatar-stack";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";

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
      className="flex h-7 shrink-0 items-center gap-1.5 rounded-control pr-2 @max-lg/conversation-bar:pl-2 pl-1 shadow-line outline-none hover:bg-alpha-4 focus-visible:ring-2 focus-visible:ring-ring/30"
      search={detailsSearch("members")}
      to="."
    >
      <AvatarStack className="@max-lg/conversation-bar:hidden">
        {memberIds.slice(0, FACES).map((memberId) => (
          <ChatAvatar
            key={memberId}
            size="sm"
            speaker={memberSpeaker(members, memberId)}
          />
        ))}
      </AvatarStack>
      <span className="font-medium text-ink-secondary text-label tabular-nums leading-4">
        {memberCount}
      </span>
    </Link>
  );
}
