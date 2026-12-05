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

export function SourceRow({
  actions,
  source,
}: {
  readonly actions: SourceActions;
  readonly source: Source;
}) {
  return (
    <div className="relative flex h-12 shrink-0 items-center rounded-md px-2 hover:bg-alpha-4">
      <div className="flex w-9 shrink-0 items-center">
        <SourceTile kind={source.kind} muted size={24} />
      </div>
      <Link
        className="min-w-0 flex-1 truncate font-medium text-ink text-label/4.5 outline-none before:absolute before:inset-0 lg:w-45 lg:flex-none"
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
      <div
        className={cn(
          "hidden min-w-0 grow basis-0 truncate text-label/4.5 lg:block",
          source.lastEvent ? "text-ink-muted" : "text-ink-faint"
        )}
      >
        {source.lastEvent?.title ?? "No events yet"}
      </div>
      <div className="hidden w-18 shrink-0 font-mono text-ink-faint text-xs/4 lg:block">
        {source.lastEvent ? clockTime(source.lastEvent.at) : null}
      </div>
      <div className="relative flex shrink-0 items-center justify-end gap-2 pl-2 lg:w-55">
        <StatusLabel status={source.status} />
        <SourceConnectionActions actions={actions} source={source} />
      </div>
    </div>
  );
}
