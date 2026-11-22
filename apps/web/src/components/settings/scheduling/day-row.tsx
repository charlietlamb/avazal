import type { Weekday, WeeklyRange } from "@avazal/schema/calendar/scheduling";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { cn } from "@avazal/ui/lib/utils";
import { PlusIcon, XIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { RowIconSlot } from "@/components/settings/scheduling/row-icon-slot";
import { TimeInput } from "@/components/settings/scheduling/time-input";
import {
  addRange,
  DAY_LABELS,
  rangeProblem,
  rangesOn,
  removeRange,
  updateRange,
} from "@/settings/scheduling/scheduling-form";

const LINE = "group/day flex h-9 shrink-0 items-center gap-2 px-4";
const REVEAL =
  "opacity-0 transition-opacity duration-enter focus-visible:opacity-100 group-hover/day:opacity-100 group-focus-within/day:opacity-100 pointer-coarse:opacity-100";

function DayName({
  children,
  faint,
}: {
  readonly children?: ReactNode;
  readonly faint: boolean;
}) {
  return (
    <span
      className={cn(
        "w-22 shrink-0 text-label leading-5",
        faint ? "text-ink-faint" : "text-ink-secondary"
      )}
    >
      {children}
    </span>
  );
}

function RangeLine({
  add,
  day,
  id,
  label,
  onChange,
  onRemove,
  range,
}: {
  readonly add: ReactNode;
  readonly day: string | undefined;
  readonly id: string;
  readonly label: string;
  readonly onChange: (change: Pick<WeeklyRange, "start" | "end">) => void;
  readonly onRemove: () => void;
  readonly range: WeeklyRange;
}) {
  const problem = rangeProblem(range);
  const problemId = problem ? `${id}-problem` : undefined;
  return (
    <div className={LINE}>
      <DayName faint={false}>{day}</DayName>
      <TimeInput
        describedBy={problemId}
        invalid={problem !== null}
        label={`${label} start`}
        minutes={range.start}
        onCommit={(start) => onChange({ start, end: range.end })}
      />
      <span aria-hidden className="text-ink-faint text-xs leading-4">
        –
      </span>
      <TimeInput
        describedBy={problemId}
        invalid={problem !== null}
        label={`${label} end`}
        minutes={range.end}
        onCommit={(end) => onChange({ start: range.start, end })}
      />
      <span
        className="min-w-0 flex-1 truncate pl-2 text-destructive text-xs leading-4"
        id={problemId}
        role={problem ? "alert" : undefined}
      >
        {problem}
      </span>
      {add}
      <IconButton
        aria-label={`Remove ${label}`}
        className={REVEAL}
        look="row"
        onClick={onRemove}
        type="button"
      >
        <XIcon className="size-3" />
      </IconButton>
    </div>
  );
}

export function DayRow({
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
  const add = (
    <IconButton
      aria-label={
        today.length === 0 ? `Add ${label} ${noun}` : `Split ${label}`
      }
      className={today.length === 0 ? undefined : REVEAL}
      look="row"
      onClick={() => onChange(addRange(ranges, day))}
      type="button"
    >
      <PlusIcon className="size-3.5" />
    </IconButton>
  );
  if (today.length === 0) {
    return (
      <div className={LINE}>
        <DayName faint>{label}</DayName>
        <span className="min-w-0 flex-1 text-ink-subtle text-label leading-5">
          {empty}
        </span>
        {add}
        <RowIconSlot />
      </div>
    );
  }
  return today.map(({ index, range }, position) => (
    <RangeLine
      add={position === 0 ? add : <RowIconSlot />}
      day={position === 0 ? label : undefined}
      id={`${id}-${day}-${position}`}
      key={index}
      label={`${label} ${noun} ${position + 1}`}
      onChange={(change) => onChange(updateRange(ranges, index, change))}
      onRemove={() => onChange(removeRange(ranges, index))}
      range={range}
    />
  ));
}
