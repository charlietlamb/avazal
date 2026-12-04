import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import type { Source } from "@/ledger/api/contract/source";
import { SourceTile } from "@/ledger/components/source-icon/source-tile";
import { StatusLabel } from "@/ledger/components/status/status-label";
import { ReconnectButton } from "@/ledger/features/sources/reconnect-button";
import { clockTime } from "@/ledger/lib/format-time";

export function SourceCard({ source }: { readonly source: Source }) {
  const { lastEvent } = source;
  return (
    <div className="relative flex flex-col gap-4 rounded-lg p-4 shadow-[inset_0_0_0_1px_var(--color-border)] hover:bg-alpha-4">
      <div className="flex items-center gap-2.5">
        <SourceTile kind={source.kind} size={32} />
        <Link
          className="font-medium text-ink text-sm/5 outline-none before:absolute before:inset-0"
          params={{ sourceId: source.id }}
          to="/sources/$sourceId"
        >
          {source.name}
        </Link>
        <div className="ml-auto">
          <StatusLabel status={source.status} />
        </div>
      </div>
      <div className="flex h-7 shrink-0 items-center gap-3">
        <div
          className={cn(
            "grow truncate text-label/4.5",
            lastEvent ? "text-ink-muted" : "text-ink-faint"
          )}
        >
          {lastEvent ? (lastEvent.brief ?? lastEvent.title) : "No events yet"}
        </div>
        {source.status === "disconnected" ? (
          <div className="relative">
            <ReconnectButton />
          </div>
        ) : null}
        {lastEvent && source.status !== "disconnected" ? (
          <div className="shrink-0 font-mono text-ink-faint text-xs/4">
            {clockTime(lastEvent.at)}
          </div>
        ) : null}
      </div>
    </div>
  );
}
