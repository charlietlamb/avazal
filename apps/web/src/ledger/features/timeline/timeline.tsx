import { entryKey } from "@/ledger/features/timeline/collapse-events";
import { TimelineEntryLine } from "@/ledger/features/timeline/timeline-entry-line";
import { TimelineOmitted } from "@/ledger/features/timeline/timeline-omitted";
import type { TimelineModel } from "@/ledger/features/timeline/use-timeline";

export function Timeline({
  timeline: { chain, earlier, entries, events, expand, gap, hidden },
}: {
  readonly timeline: TimelineModel;
}) {
  const end = entries.length - 1;
  return (
    <ol className="mt-4.5 flex flex-col">
      {entries.map((entry, index) => {
        const line = (
          <TimelineEntryLine
            entry={entry}
            events={events}
            first={index === 0}
            key={entryKey(entry)}
            last={index === end}
            onExpand={expand}
            terminal={index === end ? chain.state : undefined}
          />
        );
        return index === gap && hidden > 0
          ? [
              line,
              <TimelineOmitted
                count={hidden}
                key="omitted"
                loading={earlier.loading}
                onToggle={earlier.toggle}
                open={earlier.open}
              />,
            ]
          : line;
      })}
    </ol>
  );
}
