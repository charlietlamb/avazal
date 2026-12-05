import { cn } from "@avazal/ui/lib/utils";
import { SourceTile } from "@/ledger/components/source-icon/source-tile";
import { StatusLabel } from "@/ledger/components/status/status-label";
import type { SourceItem } from "@/ledger/features/sources/source-item";
import { SourceItemName } from "@/ledger/features/sources/source-item-name";
import { clockTime } from "@/ledger/lib/format-time";

export function SourceCard({ item }: { readonly item: SourceItem }) {
  const { lastEvent } = item;
  return (
    <div className="relative flex flex-col gap-4 rounded-lg p-4 shadow-[inset_0_0_0_1px_var(--color-border)] hover:bg-alpha-4">
      <div className="flex items-center gap-2.5">
        <SourceTile kind={item.kind} size={32} />
        <SourceItemName
          className="min-w-0 truncate font-medium text-ink text-sm/5"
          item={item}
        />
        <div className="ml-auto shrink-0">
          <StatusLabel label={item.statusLabel} status={item.status} />
        </div>
      </div>
      <div className="flex h-7 shrink-0 items-center gap-3">
        <div
          className={cn(
            "grow truncate text-label/4.5",
            lastEvent ? "text-ink-muted" : "text-ink-faint"
          )}
        >
          {lastEvent?.title ?? "No events yet"}
        </div>
        <div className="relative flex items-center gap-2">{item.actions}</div>
        {lastEvent && item.status !== "disconnected" ? (
          <div className="shrink-0 font-mono text-ink-faint text-xs/4">
            {clockTime(lastEvent.at)}
          </div>
        ) : null}
      </div>
    </div>
  );
}
