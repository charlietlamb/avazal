import { cn } from "@avazal/ui/lib/utils";
import { SourceTile } from "@/ledger/components/source-icon/source-tile";
import { StatusLabel } from "@/ledger/components/status/status-label";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
import type { SourceItem } from "@/ledger/features/sources/source-item";
import { SourceItemName } from "@/ledger/features/sources/source-item-name";
import { clockTime } from "@/ledger/lib/format-time";

export function SourceRow({ item }: { readonly item: SourceItem }) {
  return (
    <div className="relative flex h-12 shrink-0 items-center rounded-md px-2 hover:bg-alpha-4">
      <div className="flex w-9 shrink-0 items-center">
        <SourceTile kind={item.kind} logo={item.logo} muted size={24} />
      </div>
      <SourceItemName
        className="min-w-0 flex-1 truncate font-medium text-ink text-label/4.5 lg:w-45 lg:flex-none"
        item={item}
      />
      <TruncatedText
        className={cn(
          "hidden grow basis-0 pr-2 text-label/4.5 lg:block",
          item.lastEvent ? "text-ink-muted" : "text-ink-faint"
        )}
      >
        {item.lastEvent?.title ?? "No events yet"}
      </TruncatedText>
      <div className="hidden w-18 shrink-0 font-mono text-ink-faint text-xs/4 lg:block">
        {item.lastEvent ? clockTime(item.lastEvent.at) : null}
      </div>
      <div className="relative grid shrink-0 grid-cols-[minmax(0,1fr)_minmax(0,max-content)_1.75rem] items-center gap-2 pl-2 lg:w-60">
        <div className="col-start-2 row-start-1 min-w-0">
          <StatusLabel
            label={item.statusLabel}
            labelClassName="max-sm:sr-only"
            status={item.status}
          />
        </div>
        {item.actions}
      </div>
    </div>
  );
}
