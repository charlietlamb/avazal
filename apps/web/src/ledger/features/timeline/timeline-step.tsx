import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import type { ChainState } from "@/ledger/api/contract/chain";
import type { EventView } from "@/ledger/api/contract/event";
import { TimelineRail } from "@/ledger/features/timeline/timeline-rail";
import { timelineStamp } from "@/ledger/features/timeline/timeline-time";
import { dayAndTime } from "@/ledger/lib/format-time";

export const TIMELINE_ROW =
  "-mx-2.5 flex h-8 min-w-0 items-center gap-1.75 rounded-compact px-2.5 text-left outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4";

export const TIMELINE_BODY = "flex min-w-0 pt-0.5 pb-3 pl-3.5";

export const TIMELINE_NAME =
  "inline-block max-w-40 truncate align-bottom font-medium text-ink max-sm:max-w-24";

export function TimelineStep({
  event,
  first,
  last,
  terminal,
  children,
}: {
  readonly event: EventView;
  readonly first: boolean;
  readonly last: boolean;
  readonly terminal?: ChainState;
  readonly children: ReactNode;
}) {
  return (
    <li className="flex">
      <time
        className="w-21 shrink-0 pt-2.5 text-ink-subtle text-xs/4 tabular-nums max-sm:hidden"
        dateTime={event.occurredAt}
        title={dayAndTime(event.occurredAt)}
      >
        {timelineStamp(event.occurredAt)}
      </time>
      <TimelineRail first={first} last={last} terminal={terminal} />
      <div className={cn(TIMELINE_BODY, "grow basis-0 flex-col")}>
        {children}
      </div>
    </li>
  );
}
