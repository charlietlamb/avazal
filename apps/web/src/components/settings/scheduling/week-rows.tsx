import type { WeeklyRange } from "@avazal/schema/calendar/scheduling";
import { DayRow } from "@/components/settings/scheduling/day-row";
import { WEEK } from "@/settings/scheduling/scheduling-form";

export function WeekRows({
  empty,
  id,
  noun,
  onChange,
  ranges,
}: {
  readonly empty: string;
  readonly id: string;
  readonly noun: string;
  readonly onChange: (ranges: readonly WeeklyRange[]) => void;
  readonly ranges: readonly WeeklyRange[];
}) {
  return WEEK.map((day) => (
    <DayRow
      day={day}
      empty={empty}
      id={id}
      key={day}
      noun={noun}
      onChange={onChange}
      ranges={ranges}
    />
  ));
}
