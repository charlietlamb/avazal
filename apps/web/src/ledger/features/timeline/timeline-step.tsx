import type { ReactNode } from "react";
import type { ChainState } from "@/ledger/api/contract/chain";
import type { EventView } from "@/ledger/api/contract/event";
import { TimelineRail } from "@/ledger/features/timeline/timeline-rail";
import { timelineStamp } from "@/ledger/features/timeline/timeline-time";
import { dayAndTime } from "@/ledger/lib/format-time";

export const TIMELINE_ROW =
  "-mx-1.5 flex h-6 min-w-0 items-center gap-1.75 rounded-md px-1.5 text-left outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4";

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
      <div className="flex min-w-0 grow basis-0 flex-col pt-1.5 pb-4 pl-3.5">
        {children}
      </div>
    </li>
  );
}
