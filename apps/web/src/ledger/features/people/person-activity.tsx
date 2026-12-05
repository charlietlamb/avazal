import { useSuspenseInfiniteQuery } from "@tanstack/react-query";
import { ActivityDay } from "@/ledger/features/people/activity-day";
import { relativeDayLabel } from "@/ledger/lib/format-time";
import { personEventsOptions } from "@/ledger/queries/people-queries";

export function PersonActivity({ personId }: { readonly personId: string }) {
  const { data } = useSuspenseInfiniteQuery(personEventsOptions(personId));
  const days = Map.groupBy(
    data.pages.flatMap((page) => page.items),
    (event) => relativeDayLabel(event.occurredAt)
  );
  return (
    <div className="-mx-2 flex min-h-0 grow basis-0 flex-col overflow-y-auto pt-3">
      {[...days].map(([label, events]) => (
        <ActivityDay events={events} key={label} label={label} />
      ))}
    </div>
  );
}
