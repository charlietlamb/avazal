import { memo } from "react";
import type { EventView } from "@/api/contract/event";
import type { SourceSummary } from "@/api/contract/source";
import { LogEventDetails } from "@/features/log/log-event-details";
import { LogRowHeader } from "@/features/log/log-row-header";

export const LogRow = memo(function LogRow({
  event,
  source,
  expanded,
  onToggle,
}: {
  readonly event: EventView;
  readonly expanded: boolean;
  readonly onToggle: (id: string) => void;
  readonly source: SourceSummary;
}) {
  const header = (
    <LogRowHeader
      event={event}
      expanded={expanded}
      onToggle={onToggle}
      source={source}
    />
  );
  if (!expanded) {
    return header;
  }
  return (
    <div className="flex flex-col rounded-md bg-alpha-4 shadow-[inset_0_0_0_0.5px_var(--color-border)]">
      {header}
      <LogEventDetails event={event} source={source} />
    </div>
  );
});
