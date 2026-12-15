import { ScheduleDays } from "@/components/triggers/editor/schedule-days";
import { ScheduleTime } from "@/components/triggers/editor/schedule-time";
import { TRIGGER_PARTS } from "@/components/triggers/editor/trigger-editor-styles";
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
    <span className={TRIGGER_PARTS}>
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
