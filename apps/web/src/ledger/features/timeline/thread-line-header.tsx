import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import type { EventView } from "@/ledger/api/contract/event";
import { eventActorName } from "@/ledger/features/timeline/timeline-event-actor";
import { clockTime, dayAndTime } from "@/ledger/lib/format-time";

export function ThreadLineHeader({
  event,
  children,
  timeClassName = "text-ink-subtle",
}: {
  readonly event: EventView;
  readonly children: ReactNode;
  readonly timeClassName?: string;
}) {
  return (
    <div className="flex items-center gap-3">
      <p className="min-w-0 grow basis-0 truncate text-ink-muted text-label/5">
        <span className="font-medium text-ink">{eventActorName(event)}</span>{" "}
        {children}
      </p>
      <time
        className={cn("shrink-0 text-xs/4 tabular-nums", timeClassName)}
        dateTime={event.occurredAt}
        title={dayAndTime(event.occurredAt)}
      >
        {clockTime(event.occurredAt)}
      </time>
    </div>
  );
}
