import { OptionSelect } from "@/components/settings/forms/option-select";
import { browserTimeZone } from "@/lib/browser-time-zone";
import { clockLabel, clockTimes } from "@/triggers/schedule-days";

export function ScheduleTime({
  at,
  onChange,
}: {
  readonly at: string;
  readonly onChange: (at: string) => void;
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
      <span className="whitespace-nowrap pl-0.5 text-ink-faint text-xs leading-4">
        {browserTimeZone()}
      </span>
    </span>
  );
}
