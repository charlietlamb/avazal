import { useSuspenseInfiniteQuery } from "@tanstack/react-query";
import type { Person } from "@/ledger/api/contract/person";
import { ActivityDay } from "@/ledger/features/people/activity-day";
import { relativeDayLabel } from "@/ledger/lib/format-time";
import { personActivityOptions } from "@/ledger/queries/person-activity-queries";

export function PersonActivity({ person }: { readonly person: Person }) {
  const { data } = useSuspenseInfiniteQuery(personActivityOptions(person));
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
