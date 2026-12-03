import { ScheduleDays } from "@/components/triggers/editor/schedule-days";
import { ScheduleTime } from "@/components/triggers/editor/schedule-time";
import type { ScheduleValues } from "@/triggers/schedule-days";

export function ScheduleWhen({
  onChange,
  schedule,
  zone,
}: {
  readonly onChange: (schedule: ScheduleValues) => void;
  readonly schedule: ScheduleValues;
  readonly zone: string | null;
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
        zone={zone}
      />
    </span>
  );
}
