import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { cn } from "@avazal/ui/lib/utils";
import type { CSSProperties } from "react";
import { firstName } from "@/chat/directory/chat-directory";
import { typingLine } from "@/chat/realtime/realtime-model";
import { useTypingMembers } from "@/chat/realtime/use-realtime";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

const DOTS = [0, 1, 2] as const;

export function TypingIndicator({
  conversationId,
  threadRootId,
}: {
  readonly conversationId: ConversationId;
  readonly threadRootId: ExternalId | null;
}) {
  const { members } = useChatDirectory();
  const line = typingLine(
    useTypingMembers(conversationId, threadRootId).map((memberId) =>
      firstName(members, memberId)
    )
  );
  return (
    <div
      aria-live="polite"
      className="pointer-events-none absolute inset-x-0 bottom-full flex h-5 px-2 text-ink-faint text-xs"
      data-typing-line=""
    >
      <div
        className={cn(
          "flex min-w-0 items-center gap-1.5 rounded-full bg-panel px-2 transition-opacity",
          line === null
            ? "opacity-0 duration-exit"
            : "starting:opacity-0 delay-(--typing-delay) duration-enter"
        )}
      >
        {line === null ? null : (
          <>
            <span className="truncate">
              <span className="font-medium">{line.who}</span> {line.verb}
            </span>
            <span aria-hidden className="flex shrink-0 gap-1">
              {DOTS.map((dot) => (
                <span
                  className="size-1.25 animate-typing-dot rounded-full bg-ink-faint"
                  key={dot}
                  style={{ "--dot": dot } as CSSProperties}
                />
              ))}
            </span>
          </>
        )}
      </div>
    </div>
  );
}
