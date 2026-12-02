import type { ALL_HISTORY, HistoryDays } from "@avazal/schema/chat/chat";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { historyStart } from "@/chat/messages/history/history-depth";
import { ReminderIcon } from "@/components/chat/chat-icons";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { HistoryDepthItems } from "@/components/chat/stream/lines/history-depth-items";
import { HistoryEdgeLine } from "@/components/chat/stream/lines/history-edge-line";

const startFormat = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

export function HistoryCutLine({
  days,
  workspaceId,
}: {
  readonly days: Exclude<HistoryDays, typeof ALL_HISTORY>;
  readonly workspaceId: ChatWorkspaceId;
}) {
  const { now } = useChatDirectory();
  const start = historyStart(days, now.getTime());
  return (
    <HistoryEdgeLine>
      <ReminderIcon className="size-3 shrink-0 text-ink-subtle" />
      <span className="text-ink-faint">
        Messages before {startFormat.format(start)} weren't imported
      </span>
      <DropdownMenu>
        <DropdownMenuTrigger
          className={cn(
            "rounded-xs font-medium text-ink-muted outline-none hover:text-ink",
            FOCUS_RING
          )}
        >
          Import more
        </DropdownMenuTrigger>
        <DropdownMenuContent align="center" className="min-w-40">
          <HistoryDepthItems historyDays={days} workspaceId={workspaceId} />
        </DropdownMenuContent>
      </DropdownMenu>
    </HistoryEdgeLine>
  );
}
