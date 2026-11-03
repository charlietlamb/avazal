import type { ExternalId } from "@avazal/schema/chat-ids";
import { cn } from "@avazal/ui/lib/utils";
import { memberName, memberSpeaker } from "@/chat/chat-directory";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";

export function PeopleView({
  ids,
  muted = false,
}: {
  readonly ids: readonly ExternalId[];
  readonly muted?: boolean;
}) {
  const { members } = useChatDirectory();
  const [first, ...rest] = ids;
  if (first === undefined) {
    return null;
  }
  return (
    <span className="flex min-w-0 items-center gap-2">
      <ChatAvatar size="xs" speaker={memberSpeaker(members, first)} />
      <span
        className={cn(
          "truncate text-ink-body text-label",
          muted && "text-ink-muted"
        )}
      >
        {memberName(members, first)}
      </span>
      {rest.length === 0 ? null : (
        <span className="text-ink-subtle text-xs">+{rest.length}</span>
      )}
    </span>
  );
}
