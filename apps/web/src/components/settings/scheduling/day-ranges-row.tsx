import type { Weekday, WeeklyRange } from "@avazal/schema/scheduling";
import { Button } from "@avazal/ui/components/button";
import { PlusIcon } from "@phosphor-icons/react";
import { RangeInputs } from "@/components/settings/scheduling/range-inputs";
import { SettingsRow } from "@/components/settings/settings-row";
import {
  addRange,
  DAY_LABELS,
  rangesOn,
  removeRange,
  updateRange,
} from "@/settings/scheduling-form";

export function DayRangesRow({
  day,
  empty,
  id,
  noun,
  onChange,
  ranges,
}: {
  readonly day: Weekday;
  readonly empty: string;
  readonly id: string;
  readonly noun: string;
  readonly onChange: (ranges: readonly WeeklyRange[]) => void;
  readonly ranges: readonly WeeklyRange[];
}) {
  const today = rangesOn(ranges, day);
  const label = DAY_LABELS[day];
  return (
    <SettingsRow
      control={
        <div className="flex flex-col items-end gap-2">
          {today.map(({ index, range }, position) => (
            <RangeInputs
              id={`${id}-${day}-${position}`}
              key={index}
              label={`${label} ${noun} ${position + 1}`}
              onChange={(change) =>
                onChange(updateRange(ranges, index, change))
              }
              onRemove={() => onChange(removeRange(ranges, index))}
              range={range}
            />
          ))}
          <Button
            onClick={() => onChange(addRange(ranges, day))}
            size="mail"
            type="button"
            variant="quiet"
          >
            <PlusIcon />
            {today.length === 0 ? `Add ${noun}` : "Split day"}
          </Button>
        </div>
      }
      description={today.length === 0 ? empty : undefined}
      title={label}
    />
  );
}
