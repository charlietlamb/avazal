import type { ConversationId, ExternalId } from "@avazal/schema/chat-ids";
import { firstName } from "@/chat/chat-directory";
import { typingLabel } from "@/chat/realtime-model";
import { useTypingMembers } from "@/chat/use-realtime";
import { useChatDirectory } from "@/components/chat/chat-context";

export function TypingIndicator({
  conversationId,
  threadRootId,
}: {
  readonly conversationId: ConversationId;
  readonly threadRootId: ExternalId | null;
}) {
  const { members } = useChatDirectory();
  const label = typingLabel(
    useTypingMembers(conversationId, threadRootId).map((memberId) =>
      firstName(members, memberId)
    )
  );
  return (
    <p
      aria-live="polite"
      className="pointer-events-none absolute bottom-full left-1 mb-1 h-3.5 truncate text-2xs text-ink-muted leading-3.5"
    >
      {label}
    </p>
  );
}
