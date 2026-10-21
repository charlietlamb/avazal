import type { WeeklyRange } from "@avazal/schema/scheduling";
import { Button } from "@avazal/ui/components/button";
import { Input } from "@avazal/ui/components/input";
import { XIcon } from "@phosphor-icons/react";
import {
  clockToMinutes,
  minutesToClock,
  rangeProblem,
} from "@/settings/scheduling-form";

export function RangeInputs({
  id,
  label,
  onChange,
  onRemove,
  range,
}: {
  readonly id: string;
  readonly label: string;
  readonly onChange: (change: Pick<WeeklyRange, "start" | "end">) => void;
  readonly onRemove: () => void;
  readonly range: WeeklyRange;
}) {
  const problem = rangeProblem(range);
  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-2">
        <Input
          aria-describedby={problem ? `${id}-problem` : undefined}
          aria-invalid={problem !== null}
          aria-label={`${label} start`}
          className="w-28 tabular-nums"
          onChange={(event) =>
            onChange({
              start: clockToMinutes(event.target.value),
              end: range.end,
            })
          }
          step={300}
          type="time"
          value={minutesToClock(range.start)}
        />
        <span className="text-ink-faint text-xs">to</span>
        <Input
          aria-describedby={problem ? `${id}-problem` : undefined}
          aria-invalid={problem !== null}
          aria-label={`${label} end`}
          className="w-28 tabular-nums"
          onChange={(event) =>
            onChange({
              start: range.start,
              end: clockToMinutes(event.target.value),
            })
          }
          step={300}
          type="time"
          value={minutesToClock(range.end)}
        />
        <Button
          aria-label={`Remove ${label}`}
          onClick={onRemove}
          size="mail-icon"
          type="button"
          variant="ghost"
        >
          <XIcon />
        </Button>
      </div>
      {problem ? (
        <span
          className="text-destructive text-xs leading-4"
          id={`${id}-problem`}
          role="alert"
        >
          {problem}
        </span>
      ) : null}
    </div>
  );
}
