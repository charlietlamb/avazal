import { ScheduleDays } from "@/components/triggers/editor/schedule-days";
import { ScheduleTime } from "@/components/triggers/editor/schedule-time";
import type { ScheduleValues } from "@/triggers/trigger-draft";

export function ScheduleWhen({
  onChange,
  schedule,
}: {
  readonly onChange: (schedule: ScheduleValues) => void;
  readonly schedule: ScheduleValues;
}) {
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-1.5">
      <ScheduleDays
        days={schedule.days}
        onChange={(days) => onChange({ ...schedule, days })}
      />
      <ScheduleTime
        at={schedule.at}
        onChange={(at) => onChange({ ...schedule, at })}
      />
    </span>
  );
}
