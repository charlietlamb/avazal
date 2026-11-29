import { OptionSelect } from "@/components/settings/forms/option-select";
import { timeZoneLabel } from "@/settings/scheduling/scheduling-form";
import { clockLabel, clockTimes } from "@/triggers/schedule-days";

export function ScheduleTime({
  at,
  onChange,
  zone,
}: {
  readonly at: string;
  readonly onChange: (at: string) => void;
  readonly zone: string | null;
}) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="px-1 text-ink-faint text-label leading-4.5">at</span>
      <OptionSelect
        label={clockLabel}
        look="pill"
        name="Time"
        onChange={onChange}
        options={clockTimes(at)}
        value={at}
      />
      {zone === null ? null : (
        <span className="whitespace-nowrap pl-0.5 text-ink-faint text-xs leading-4">
          {timeZoneLabel(zone)}
        </span>
      )}
    </span>
  );
}
