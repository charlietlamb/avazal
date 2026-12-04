import { useSuspenseQuery } from "@tanstack/react-query";
import { isToday } from "@/features/triggers/run-days";
import { RunGroupHeading } from "@/features/triggers/run-group-heading";
import { RunLine } from "@/features/triggers/run-line";
import { runsOptions } from "@/queries/trigger-queries";

export function RecentRuns() {
  const { data } = useSuspenseQuery(runsOptions());
  const runs = data.items.filter((run) => isToday(run.at));
  if (runs.length === 0) {
    return null;
  }
  return (
    <section className="mt-7 flex flex-col">
      <RunGroupHeading>Fired today</RunGroupHeading>
      {runs.map((run) => (
        <RunLine key={run.id} run={run} variant="activity" />
      ))}
    </section>
  );
}
