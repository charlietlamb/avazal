import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { cn } from "@avazal/ui/lib/utils";
import type { CSSProperties } from "react";
import { memberSpeaker } from "@/chat/directory/chat-directory";
import { typingLabel } from "@/chat/realtime/realtime-model";
import { useTypingMembers } from "@/chat/realtime/use-realtime";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

const DOTS = [0, 1, 2] as const;

export function TypingIndicator({
  className,
  conversationId,
  threadRootId,
}: {
  readonly className?: string;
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
        "pointer-events-none flex h-6 items-center gap-1.5 px-2 transition-opacity duration-enter",
        label === null && "opacity-0",
        className
      )}
    >
      <span className="flex size-5 shrink-0 items-center justify-center gap-0.75">
        {DOTS.map((dot) => (
          <span
            className="size-1 animate-typing-dot rounded-2xs bg-ink-muted"
            key={dot}
            style={{ "--dot": dot } as CSSProperties}
          />
        ))}
      </span>
      <span className="truncate text-ink-faint text-xs">{label}</span>
    </div>
  );
}
