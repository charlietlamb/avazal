import type { WeeklyRange } from "@avazal/schema/scheduling";
import { DayRangesRow } from "@/components/settings/scheduling/day-ranges-row";
import { SettingsGroup } from "@/components/settings/settings-group";
import { SettingsList } from "@/components/settings/settings-list";
import { WEEK } from "@/settings/scheduling-form";

export function WeeklyRangesGroup({
  description,
  empty,
  id,
  noun,
  onChange,
  ranges,
  title,
}: {
  readonly description: string;
  readonly empty: string;
  readonly id: string;
  readonly noun: string;
  readonly onChange: (ranges: readonly WeeklyRange[]) => void;
  readonly ranges: readonly WeeklyRange[];
  readonly title: string;
}) {
  return (
    <SettingsGroup description={description} title={title}>
      <SettingsList>
        {WEEK.map((day) => (
          <DayRangesRow
            day={day}
            empty={empty}
            id={id}
            key={day}
            noun={noun}
            onChange={onChange}
            ranges={ranges}
          />
        ))}
      </SettingsList>
    </SettingsGroup>
  );
}
