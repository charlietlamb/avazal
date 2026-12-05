import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import type { Source } from "@/ledger/api/contract/source";
import { SourceTile } from "@/ledger/components/source-icon/source-tile";
import { StatusLabel } from "@/ledger/components/status/status-label";
import {
  type SourceActions,
  SourceConnectionActions,
} from "@/ledger/features/sources/source-connection-actions";
import { clockTime } from "@/ledger/lib/format-time";

export function SourceCard({
  actions,
  source,
}: {
  readonly actions: SourceActions;
  readonly source: Source;
}) {
  const { lastEvent } = source;
  return (
    <div className="relative flex flex-col gap-4 rounded-lg p-4 shadow-[inset_0_0_0_1px_var(--color-border)] hover:bg-alpha-4">
      <div className="flex items-center gap-2.5">
        <SourceTile kind={source.kind} size={32} />
        <Link
          className="min-w-0 truncate font-medium text-ink text-sm/5 outline-none before:absolute before:inset-0"
          params={{ sourceId: source.id }}
          to="/sources/$sourceId"
        >
          {source.name}
          {source.kind === "github" && source.name !== "GitHub webhook" ? (
            <span className="block truncate font-normal text-ink-muted text-xs/4">
              Manual GitHub webhook
            </span>
          ) : null}
        </Link>
        <div className="ml-auto shrink-0">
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
          {lastEvent?.title ?? "No events yet"}
        </div>
        <div className="relative">
          <SourceConnectionActions actions={actions} source={source} />
        </div>
        {lastEvent && source.status !== "disconnected" ? (
          <div className="shrink-0 font-mono text-ink-faint text-xs/4">
            {clockTime(lastEvent.at)}
          </div>
        ) : null}
      </div>
    </div>
  );
}
