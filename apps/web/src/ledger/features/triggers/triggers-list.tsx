import { useSuspenseQuery } from "@tanstack/react-query";
import { filterTriggers } from "@/ledger/features/triggers/filter-triggers";
import { RecentRuns } from "@/ledger/features/triggers/recent-runs";
import { TriggerRow } from "@/ledger/features/triggers/trigger-row";
import { useTriggersSearch } from "@/ledger/features/triggers/use-triggers-search";
import { triggersOptions } from "@/ledger/queries/trigger-queries";

export function TriggersList() {
  const { search } = useTriggersSearch();
  const { data } = useSuspenseQuery(triggersOptions());
  return (
    <div className="flex min-h-0 grow basis-0 flex-col overflow-y-auto px-6 pt-3 pb-6">
      <div className="flex flex-col">
        {filterTriggers(data.items, search).map((trigger) => (
          <TriggerRow key={trigger.id} trigger={trigger} />
        ))}
      </div>
      <RecentRuns />
    </div>
  );
}
