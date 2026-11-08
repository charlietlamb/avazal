import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { cn } from "@avazal/ui/lib/utils";
import { memberSpeaker } from "@/chat/directory/chat-directory";
import { typingLabel } from "@/chat/realtime/realtime-model";
import { useTypingMembers } from "@/chat/realtime/use-realtime";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

const DOTS = ["bg-ink-muted", "bg-ink-faint", "bg-ink-subtle"] as const;

export function TypingIndicator({
  conversationId,
  threadRootId,
}: {
  readonly conversationId: ConversationId;
  readonly threadRootId: ExternalId | null;
}) {
  const { members } = useChatDirectory();
  const label = typingLabel(
    useTypingMembers(conversationId, threadRootId).map(
      (memberId) => memberSpeaker(members, memberId).name
    )
  );
  return (
    <div
      aria-live="polite"
      className={cn(
        "pointer-events-none flex h-6 items-center gap-1.5 px-2 transition-opacity duration-150",
        label === null && "opacity-0"
      )}
    >
      <span className="flex size-5 shrink-0 items-center justify-center gap-0.75">
        {DOTS.map((dot) => (
          <span className={cn("size-1 rounded-2xs", dot)} key={dot} />
        ))}
      </span>
      <span className="truncate text-ink-faint text-xs">{label}</span>
    </div>
  );
}
