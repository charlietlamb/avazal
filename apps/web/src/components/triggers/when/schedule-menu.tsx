import type { ScheduleWhen } from "@avazal/schema/ambient/triggers/trigger";
import type { Weekday } from "@avazal/schema/calendar/scheduling";
import { DropdownMenuSeparator } from "@avazal/ui/components/overlays/dropdown-menu";
import { wallClock } from "@avazal/ui/lib/time/time-label";
import { Array as Arr } from "effect";
import { PickItem } from "@/components/triggers/when/pick-item";
import { PickSub } from "@/components/triggers/when/pick-sub";
import { RemoveSource } from "@/components/triggers/when/remove-source";
import { SourceMark } from "@/components/triggers/when/source-mark";
import { useWhen } from "@/components/triggers/when/when-context";
import {
  CalendarGlyph,
  ScheduleGlyph,
} from "@/components/triggers/when/when-icons";
import {
  clockTimes,
  dayName,
  daysLabel,
  toggleDay,
  WEEK,
} from "@/triggers/schedule-days";
import { findSource, NEW_SOURCE } from "@/triggers/when-values";

const PRESETS: readonly (readonly [Weekday, ...Weekday[]])[] = [
  [
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
    "sunday",
  ],
  ["monday", "tuesday", "wednesday", "thursday", "friday"],
];

const sameDays = (a: readonly Weekday[], b: readonly Weekday[]) =>
  a.length === b.length && a.every((day) => b.includes(day));

export function ScheduleMenu() {
  const { actions, state } = useWhen();
  const schedule = findSource(state.when, "Schedule");
  const current = schedule ?? NEW_SOURCE.Schedule;
  const put = (change: Partial<ScheduleWhen>) =>
    actions.put({ ...current, ...change });
  return (
    <PickSub
      className="w-58"
      hint={
        schedule === undefined
          ? ""
          : `${daysLabel(schedule.days)}, ${wallClock(schedule.at)}`
      }
      icon={<SourceMark size={14} tag="Schedule" />}
      label="Schedule"
    >
      <PickSub
        className="w-50"
        hint={schedule === undefined ? "" : daysLabel(schedule.days)}
        icon={<CalendarGlyph />}
        label="Days"
      >
        {PRESETS.map((days) => (
          <PickItem
            checked={schedule !== undefined && sameDays(schedule.days, days)}
            key={daysLabel(days)}
            label={daysLabel(days)}
            onToggle={() => put({ days })}
          />
        ))}
        <DropdownMenuSeparator />
        {WEEK.map((day) => (
          <PickItem
            checked={schedule?.days.includes(day) ?? false}
            key={day}
            label={dayName(day)}
            onToggle={() => {
              const days = toggleDay(current.days, day);
              if (Arr.isNonEmptyReadonlyArray(days)) {
                put({ days });
              }
            }}
          />
        ))}
      </PickSub>
      <PickSub
        className="max-h-80 w-36 overflow-y-auto"
        hint={schedule === undefined ? "" : wallClock(schedule.at)}
        icon={<ScheduleGlyph />}
        label="Time"
      >
        {clockTimes(current.at).map((at) => (
          <PickItem
            checked={schedule?.at === at}
            key={at}
            label={wallClock(at)}
            onToggle={() => put({ at })}
          />
        ))}
      </PickSub>
      <RemoveSource label="Remove schedule" tag="Schedule" />
    </PickSub>
  );
}
