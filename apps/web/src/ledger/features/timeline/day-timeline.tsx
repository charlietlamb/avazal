import { Fragment } from "react";
import type { ChainState } from "@/ledger/api/contract/chain";
import type { EventView } from "@/ledger/api/contract/event";
import type { CollapseOptions } from "@/ledger/features/timeline/collapse-events";
import { TimelineDayHeader } from "@/ledger/features/timeline/timeline-day-header";
import { TimelineLine } from "@/ledger/features/timeline/timeline-line";
import { TimelineRun } from "@/ledger/features/timeline/timeline-run";
import {
  runKey,
  useTimelineDays,
} from "@/ledger/features/timeline/use-timeline-days";
import { clockTime } from "@/ledger/lib/format-time";

export function DayTimeline({
  events,
  terminal,
  ...options
}: CollapseOptions & {
  readonly events: readonly EventView[];
  readonly terminal?: ChainState;
}) {
  const { days, expand } = useTimelineDays(events, options);
  const lastId = events.at(-1)?.id;
  return (
    <ol className="mt-4.5 flex flex-col">
      {days.map(({ label, entries }) => (
        <Fragment key={label}>
          <TimelineDayHeader label={label} />
          {entries.map((entry, index) => {
            if (entry.kind === "run") {
              const key = runKey(entry.events);
              return (
                <TimelineRun
                  events={entry.events}
                  key={key}
                  onExpand={() => expand(key)}
                />
              );
            }
            const { event } = entry;
            return (
              <TimelineLine
                event={event}
                events={events}
                first={index === 0}
                key={event.id}
                last={index === entries.length - 1}
                stamp={clockTime(event.occurredAt)}
                terminal={event.id === lastId ? terminal : undefined}
              />
            );
          })}
        </Fragment>
      ))}
    </ol>
  );
}
