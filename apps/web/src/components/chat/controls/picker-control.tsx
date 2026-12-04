import { Calendar } from "@avazal/ui/components/calendar";
import { Input } from "@avazal/ui/components/inputs/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/overlays/popover";
import { wallClock } from "@avazal/ui/lib/time/time-label";
import { CalendarBlankIcon, ClockIcon } from "@phosphor-icons/react";
import { format, isValid, parseISO } from "date-fns";
import { useState } from "react";
import { useActionScope } from "@/components/chat/blocks/block-actions";
import type { ControlProps } from "@/components/chat/controls/control-props";
import { CONTROL_FACE } from "@/components/chat/controls/select-styles";
import { withValue } from "@/components/chat/controls/with-value";

const pickerLabel = (
  control: ControlProps<"picker">["control"],
  value: string | null
) => {
  if (value === null) {
    return null;
  }
  const date = parseISO(value);
  if (control.picker === "time") {
    return wallClock(value);
  }
  if (!isValid(date)) {
    return value;
  }
  return format(
    date,
    control.picker === "datetime" ? "EEE d MMM, h:mm a" : "EEE d MMM"
  );
};

const PICKER_ICON = {
  date: CalendarBlankIcon,
  time: ClockIcon,
  datetime: CalendarBlankIcon,
} as const;

export function PickerControl({ control, id }: ControlProps<"picker">) {
  const scope = useActionScope();
  const [value, setValue] = useState(control.initial);
  const Icon = PICKER_ICON[control.picker];
  const label = pickerLabel(control, value);
  const face = (
    <>
      <Icon className="size-3.25 shrink-0 text-icon" />
      {label === null ? (
        <span className="text-ink-subtle">
          {control.placeholder ?? "Pick a time"}
        </span>
      ) : (
        label
      )}
    </>
  );
  const commit = (next: string) => {
    setValue(next);
    scope.run(id, withValue(control.action, next), null);
  };
  if (scope.mode !== "inline") {
    return (
      <button
        className={CONTROL_FACE}
        disabled={scope.mode === "none"}
        onClick={() => scope.run(id, control.action, null)}
        type="button"
      >
        {face}
      </button>
    );
  }
  const date = value === null ? undefined : parseISO(value);
  return (
    <Popover>
      <PopoverTrigger
        className={CONTROL_FACE}
        disabled={scope.pending !== null}
      >
        {face}
      </PopoverTrigger>
      <PopoverContent align="start" className="p-2">
        {control.picker === "time" ? (
          <Input
            aria-label="Time"
            defaultValue={value ?? ""}
            onChange={(event) => commit(event.target.value)}
            size="sm"
            type="time"
          />
        ) : (
          <Calendar
            mode="single"
            onSelect={(day) => {
              if (day !== undefined) {
                commit(format(day, "yyyy-MM-dd"));
              }
            }}
            selected={date !== undefined && isValid(date) ? date : undefined}
          />
        )}
      </PopoverContent>
    </Popover>
  );
}
