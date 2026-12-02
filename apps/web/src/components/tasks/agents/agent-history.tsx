import type { PastClaim } from "@avazal/schema/tasks/agent-claim";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/overlays/popover";
import { FOCUS_RING_INSET } from "@avazal/ui/lib/keyboard/focus";
import { DateTime } from "effect";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { AgentAvatar } from "@/components/tasks/agents/agent-avatar";
import { personTime } from "@/mail/mail-time";
import { historyLabel } from "@/tasks/agents/agent-text";

export function AgentHistory({
  history,
}: {
  readonly history: readonly PastClaim[];
}) {
  const { now } = useChatDirectory();
  return (
    <Popover>
      <PopoverTrigger
        className={`ml-auto h-6 rounded-sm px-2 text-ink-muted text-xs outline-none hover:bg-alpha-4 hover:text-ink data-popup-open:bg-alpha-4 ${FOCUS_RING_INSET}`}
        data-design="agent-history"
      >
        {historyLabel(history.length)}
      </PopoverTrigger>
      <PopoverContent className="flex w-64 flex-col gap-1 p-2">
        {history.map((past) => (
          <div
            className="flex min-w-0 items-center gap-2 text-label leading-4.5"
            key={`${past.profile.name}:${DateTime.toEpochMillis(past.since)}`}
          >
            <AgentAvatar profile={past.profile} />
            <span className="min-w-0 flex-1 truncate text-ink-body">
              {past.profile.name}
            </span>
            <span className="shrink-0 text-ink-muted text-xs">
              {personTime(DateTime.toDateUtc(past.endedAt), now)}
            </span>
          </div>
        ))}
      </PopoverContent>
    </Popover>
  );
}
