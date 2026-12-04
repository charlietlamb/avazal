import { useSuspenseQuery } from "@tanstack/react-query";
import { HistoryRun } from "@/features/triggers/history-run";
import { groupRunsByDay } from "@/features/triggers/run-days";
import { RunGroupHeading } from "@/features/triggers/run-group-heading";
import { runsOptions } from "@/queries/trigger-queries";

export function RunHistory({ triggerId }: { readonly triggerId: string }) {
  const { data } = useSuspenseQuery(runsOptions(triggerId));
  return (
    <div className="-mx-2 flex flex-col pt-7 pb-6">
      {groupRunsByDay(data.items).map((day) => (
        <section className="not-first:mt-2 flex flex-col" key={day.heading}>
          <RunGroupHeading>{day.heading}</RunGroupHeading>
          {day.runs.map((run) => (
            <HistoryRun key={run.id} run={run} />
          ))}
        </section>
      ))}
    </div>
  );
}
