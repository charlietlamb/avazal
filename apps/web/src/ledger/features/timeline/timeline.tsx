import { entryKey } from "@/ledger/features/timeline/collapse-events";
import { TimelineEntryLine } from "@/ledger/features/timeline/timeline-entry-line";
import { TimelineOmitted } from "@/ledger/features/timeline/timeline-omitted";
import type { TimelineModel } from "@/ledger/features/timeline/use-timeline";

export function Timeline({
  timeline: { chain, earlier, entries, expand, gap, shown },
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
            events={shown}
            first={index === 0}
            key={entryKey(entry)}
            last={index === end}
            onExpand={expand}
            terminal={index === end ? chain.state : undefined}
          />
        );
        return index === gap && chain.omitted > 0
          ? [
              line,
              <TimelineOmitted
                count={chain.omitted}
                key="omitted"
                loading={earlier.loading}
                onIntent={earlier.prefetch}
                onToggle={earlier.toggle}
                open={earlier.open}
              />,
            ]
          : line;
      })}
    </ol>
  );
}
