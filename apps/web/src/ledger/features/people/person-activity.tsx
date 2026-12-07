import { ActivityDay } from "@/ledger/features/people/activity-day";
import type { PersonActivityModel } from "@/ledger/features/people/use-person-activity";

export function PersonActivity({
  activity: { days, expand },
}: {
  readonly activity: PersonActivityModel;
}) {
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
