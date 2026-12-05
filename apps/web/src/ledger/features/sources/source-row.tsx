import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import type { Source } from "@/ledger/api/contract/source";
import { SourceTile } from "@/ledger/components/source-icon/source-tile";
import { StatusLabel } from "@/ledger/components/status/status-label";
import { ReconnectButton } from "@/ledger/features/sources/reconnect-button";
import { clockTime } from "@/ledger/lib/format-time";

export function SourceRow({ source }: { readonly source: Source }) {
  return (
    <div className="relative flex h-12 shrink-0 items-center rounded-md px-2 hover:bg-alpha-4">
      <div className="flex w-9 shrink-0 items-center">
        <SourceTile kind={source.kind} muted size={24} />
      </div>
      <Link
        className="w-45 shrink-0 font-medium text-ink text-label/4.5 outline-none before:absolute before:inset-0"
        params={{ sourceId: source.id }}
        to="/sources/$sourceId"
      >
        {source.name}
      </Link>
      <div
        className={cn(
          "min-w-0 grow basis-0 truncate text-label/4.5",
          source.lastEvent ? "text-ink-muted" : "text-ink-faint"
        )}
      >
        {source.lastEvent?.title ?? "No events yet"}
      </div>
      <div className="w-18 shrink-0 font-mono text-ink-faint text-xs/4">
        {source.lastEvent ? clockTime(source.lastEvent.at) : null}
      </div>
      <div className="relative flex w-55 shrink-0 items-center justify-end gap-2.5">
        <StatusLabel status={source.status} />
        {source.status === "disconnected" ? (
          <ReconnectButton sourceId={source.id} />
        ) : null}
      </div>
    </div>
  );
}
