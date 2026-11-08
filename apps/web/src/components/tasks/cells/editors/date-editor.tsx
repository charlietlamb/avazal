import { EMPTY_VALUE } from "@avazal/schema/tasks/tasks";
import { Calendar } from "@avazal/ui/components/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/overlays/popover";
import { useState } from "react";
import type { EditorProps } from "@/components/tasks/cells/editors/editor-props";
import { useTasks } from "@/components/tasks/tasks-context";
import { dayOf, isoDayOf, shiftDay } from "@/tasks/cells/task-date";

const QUICK = [
  ["Today", 0],
  ["Tomorrow", 1],
  ["Next week", 7],
] as const;

const QUICK_CHIP =
  "rounded-item bg-chip px-1.75 py-0.75 text-ink-body text-xs leading-4 outline-none hover:bg-alpha-8 focus-visible:inset-ring focus-visible:inset-ring-ink-muted";

export function DateEditor({
  cell,
  design,
  lane,
  save,
  value,
  view,
}: EditorProps) {
  const { today } = useTasks();
  const [open, setOpen] = useState(false);
  const pick = (iso: string | null) => {
    save(iso === null ? EMPTY_VALUE : { _tag: "Date", date: iso });
    setOpen(false);
  };
  const selected = value._tag === "Date" ? dayOf(value.date) : undefined;
  return (
    <Popover onOpenChange={setOpen} open={open}>
      <PopoverTrigger className={lane} data-cell={cell} data-design={design}>
        {view}
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-60 p-1.25"
        data-design="todo-date-picker"
        sideOffset={2}
      >
        <div className="flex gap-1 p-1.25 shadow-[inset_0_-1px_0_var(--color-border)]">
          {QUICK.map(([label, days]) => (
            <button
              className={QUICK_CHIP}
              key={label}
              onClick={() => pick(shiftDay(today, days))}
              type="button"
            >
              {label}
            </button>
          ))}
        </div>
        <Calendar
          className="p-1.5"
          classNames={{
            weekdays: "hidden",
            week: "flex",
            day: "h-7 w-7.5 p-0 text-center",
            day_button:
              "inline-flex h-7 w-7.5 cursor-pointer items-center justify-center rounded-sm text-ink-body text-xs tabular-nums hover:bg-selected",
            selected:
              "[&>button]:bg-ink [&>button]:text-panel [&>button]:hover:bg-ink",
            today: "[&>button]:inset-ring [&>button]:inset-ring-line-strong",
          }}
          defaultMonth={selected ?? dayOf(today)}
          mode="single"
          onSelect={(day) => pick(day === undefined ? null : isoDayOf(day))}
          selected={selected}
        />
        {value._tag === "Date" ? (
          <button
            className="w-full rounded-sm px-2 pt-0.5 pb-1.5 text-left text-ink-muted text-label leading-4.5 outline-none hover:text-ink-secondary"
            onClick={() => pick(null)}
            type="button"
          >
            Clear date
          </button>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
