import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { StatusDot } from "@/components/triggers/status-dot";
import { ROW_LINK } from "@/components/triggers/trigger-card";
import { personTime } from "@/mail/mail-time";
import { type SourceNames, sourceLine } from "@/triggers/run-source";
import { type RunEntry, STATUS_LABEL } from "@/triggers/trigger-runs";

export function PaneRunLine({
  entry,
  names,
  now,
}: {
  readonly entry: RunEntry;
  readonly names: SourceNames;
  readonly now: Date;
}) {
  return (
    <li
      className="relative flex h-10 items-center gap-2 border-hairline border-t px-2 first:border-t-0"
      data-design="pane-run"
      data-status={entry.status}
    >
      {entry.run === null ? null : (
        <Link
          aria-label={`Open run from ${personTime(entry.at, now)}`}
          className={cn(ROW_LINK, "rounded-sm")}
          search={{ run: entry.run.id }}
          to="/w/agents"
        />
      )}
      <StatusDot tone={entry.status} />
      <span className="min-w-0 flex-1 truncate text-ink-body text-label leading-4">
        {STATUS_LABEL[entry.status]} · {sourceLine(entry, names)}
      </span>
      <span className="shrink-0 text-ink-secondary text-xs leading-4">
        {personTime(entry.at, now)}
      </span>
    </li>
  );
}
