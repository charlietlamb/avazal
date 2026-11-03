import { ALL_HISTORY, type HistoryDays } from "@avazal/schema/chat";
import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import { Button } from "@avazal/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { FOCUS_RING } from "@avazal/ui/lib/focus";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { historyStart } from "@/chat/history-depth";
import type { OlderMessages } from "@/chat/use-older-messages";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ReminderIcon } from "@/components/chat/chat-icons";
import { HistoryDepthItems } from "@/components/chat/history-depth-items";
import { RingSpinner } from "@/components/chat/ring-spinner";

const startFormat = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  year: "numeric",
});

function EdgeLine({ children }: { readonly children: ReactNode }) {
  return (
    <output
      aria-live="polite"
      className="flex h-11 items-center gap-3 px-6 text-xs"
    >
      <span className="h-px flex-1 bg-border-subtle" />
      {children}
      <span className="h-px flex-1 bg-border-subtle" />
    </output>
  );
}

function HistoryCutLine({
  days,
  workspaceId,
}: {
  readonly days: Exclude<HistoryDays, typeof ALL_HISTORY>;
  readonly workspaceId: ChatWorkspaceId;
}) {
  const { now } = useChatDirectory();
  const start = historyStart(days, now.getTime());
  return (
    <EdgeLine>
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
    </EdgeLine>
  );
}

export function HistoryEdge({
  backfilling,
  historyCut,
  older,
  hasOlder,
  intro,
  provider,
}: {
  readonly backfilling: boolean;
  readonly historyCut: boolean;
  readonly older: OlderMessages;
  readonly hasOlder: boolean;
  readonly intro: ReactNode;
  readonly provider: string | null;
}) {
  const { historyDays, workspaceId } = useChatDirectory();
  if (!hasOlder) {
    return (
      <div data-history-edge="">
        {historyCut && historyDays !== ALL_HISTORY && workspaceId !== null ? (
          <HistoryCutLine days={historyDays} workspaceId={workspaceId} />
        ) : (
          intro
        )}
      </div>
    );
  }
  if (backfilling || older.loading) {
    return (
      <div data-history-edge="">
        <EdgeLine>
          <RingSpinner className="text-ink-muted" size={12} strokeWidth={2} />
          <span className="text-ink-muted">
            {backfilling
              ? `Importing older messages${provider === null ? "" : ` from ${provider}`}…`
              : "Loading earlier messages…"}
          </span>
        </EdgeLine>
      </div>
    );
  }
  return (
    <div className="flex flex-col" data-history-edge="">
      <Button
        className="self-center text-xs"
        onClick={older.load}
        variant="quiet"
      >
        Load earlier messages
      </Button>
    </div>
  );
}
