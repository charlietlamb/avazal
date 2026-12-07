import { useSuspenseInfiniteQuery } from "@tanstack/react-query";
import type { EventView } from "@/ledger/api/contract/event";
import type { Person } from "@/ledger/api/contract/person";
import { ActivityDay } from "@/ledger/features/people/activity-day";
import { collapseRepeats } from "@/ledger/features/timeline/collapse-events";
import { useTimelineDays } from "@/ledger/features/timeline/use-timeline-days";
import { personActivityOptions } from "@/ledger/queries/person-activity-queries";

const repeatKey = (event: EventView) =>
  [event.type, event.title, event.text].join("\n");

export function PersonActivity({ person }: { readonly person: Person }) {
  const { data } = useSuspenseInfiniteQuery(personActivityOptions(person));
  const { days, expand } = useTimelineDays(
    collapseRepeats(
      data.pages.flatMap((page) => page.items),
      repeatKey
    )
  );
  return (
    <div className="-mx-2 flex flex-col pt-3 pb-9">
      {days.map(({ label, entries }) => (
        <ActivityDay
          entries={entries}
          key={label}
          label={label}
          onExpand={expand}
        />
      ))}
    </div>
  );
}
