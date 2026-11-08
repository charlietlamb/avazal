import { cn } from "@avazal/ui/lib/utils";
import { percentOf, type SyncCount } from "@/chat/workspace/workspace-state";
import { SyncBar } from "@/components/chat/connect/sync-bar";
import { SYNC_CARD } from "@/components/chat/connect/sync-card-class";

export function FullSyncProgress({
  count,
  fullSync,
}: {
  readonly count: SyncCount;
  readonly fullSync: boolean;
}) {
  return (
    <output
      aria-live="polite"
      className={cn(SYNC_CARD, "gap-2")}
      data-design="sidebar-full-sync-progress"
    >
      <span className="flex items-center justify-between gap-2">
        <span className="font-medium text-ink text-xs leading-4">
          {fullSync ? "Full sync is on" : "Importing history"}
        </span>
        <span className="text-ink-faint text-xs tabular-nums leading-4">
          {count.done} of {count.total} channels
        </span>
      </span>
      <span className="flex">
        <SyncBar percent={percentOf(count)} />
      </span>
      <span className="text-ink-faint text-xs leading-4">
        Bringing in older messages. Keep working, they fill in as they arrive.
      </span>
    </output>
  );
}
