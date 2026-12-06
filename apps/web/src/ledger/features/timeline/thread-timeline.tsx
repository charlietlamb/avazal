import { Fragment } from "react";
import type { ChainState } from "@/ledger/api/contract/chain";
import type { EventView } from "@/ledger/api/contract/event";
import type { TimelineEntry } from "@/ledger/features/timeline/collapse-events";
import { ThreadEntry } from "@/ledger/features/timeline/thread-entry";
import { TimelineDayHeader } from "@/ledger/features/timeline/timeline-day-header";
import { useTimelineDays } from "@/ledger/features/timeline/use-timeline-days";

const FOLD = { keepFirst: 2, keepLast: 3 } as const;

const entryKey = (entry: TimelineEntry) =>
  entry.kind === "event" ? entry.event.id : `run:${entry.events[0]?.id}`;

export function ThreadTimeline({
  askId,
  events,
  state,
}: {
  readonly askId: string | undefined;
  readonly events: readonly EventView[];
  readonly state: ChainState | undefined;
}) {
  const { days, expand } = useTimelineDays(events, FOLD);
  return (
    <div className="relative mt-7">
      <div
        aria-hidden
        className="absolute top-11 bottom-10 left-2.75 w-px bg-border"
      />
      <ol className="flex flex-col">
      {days.map(({ label, entries }) => (
        <Fragment key={label}>
          <TimelineDayHeader label={label} />
          {entries.map((entry) => (
            <ThreadEntry
              askId={askId}
              entry={entry}
              events={events}
              key={entryKey(entry)}
              onExpand={expand}
              state={state}
            />
          ))}
        </Fragment>
      ))}
      </ol>
    </div>
  );
}
