import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { cn } from "@avazal/ui/lib/utils";
import { type CSSProperties, useState } from "react";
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
  const active = line !== null;
  const [lastLine, setLastLine] = useState(line);
  if (
    line !== null &&
    (line.who !== lastLine?.who || line.verb !== lastLine?.verb)
  ) {
    setLastLine(line);
  }
  const displayLine = line ?? lastLine;

  return (
    <div
      className="pointer-events-none h-6 text-ink-muted text-xs"
      data-typing-line=""
    >
      <span aria-live="polite" className="sr-only">
        {line === null ? "" : `${line.who} ${line.verb}`}
      </span>
      <div
        aria-hidden
        className={cn(
          "flex h-full min-w-0 items-center gap-1.5 rounded-t-panel bg-palette-band px-4 transition-opacity ease-out",
          active
            ? "opacity-100 starting:opacity-0 delay-(--typing-delay) duration-enter"
            : "opacity-0 duration-exit"
        )}
      >
        {displayLine === null ? null : (
          <>
            <span className="truncate">
              <span className="font-medium">{displayLine.who}</span>{" "}
              {displayLine.verb}
            </span>
            <span className="flex shrink-0 gap-1">
              {DOTS.map((dot) => (
                <span
                  className={cn(
                    "size-1.25 animate-typing-dot rounded-full bg-current",
                    !active && "[animation-play-state:paused]"
                  )}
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
