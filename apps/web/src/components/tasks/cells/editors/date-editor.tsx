import { EMPTY_VALUE } from "@avazal/schema/tasks/tasks";
import { Calendar } from "@avazal/ui/components/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/overlays/popover";
import { MENU_HINT, MENU_ITEM, MENU_SEPARATOR } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { format } from "date-fns";
import { useState } from "react";
import type { EditorProps } from "@/components/tasks/cells/editors/editor-props";
import { useTasks } from "@/components/tasks/tasks-context";
import { dayOf, isoDayOf, shiftDay } from "@/tasks/cells/task-date";

const QUICK = [
  ["Today", 0],
  ["Tomorrow", 1],
  ["Next week", 7],
] as const;

const ROW = cn(
  MENU_ITEM,
  "hover:bg-menu-selected focus-visible:bg-menu-selected"
);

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
        className="w-60 p-1"
        data-design="todo-date-picker"
        sideOffset={4}
      >
        {QUICK.map(([label, days]) => {
          const iso = shiftDay(today, days);
          return (
            <button
              className={ROW}
              key={label}
              onClick={() => pick(iso)}
              type="button"
            >
              {label}
              <span className={MENU_HINT}>
                {format(dayOf(iso), "EEE d MMM")}
              </span>
            </button>
          );
        })}
        <div className={MENU_SEPARATOR} />
        <Calendar
          className="px-1"
          defaultMonth={selected ?? dayOf(today)}
          mode="single"
          onSelect={(day) => pick(day === undefined ? null : isoDayOf(day))}
          selected={selected}
        />
        {value._tag === "Date" ? (
          <>
            <div className={MENU_SEPARATOR} />
            <button className={ROW} onClick={() => pick(null)} type="button">
              Clear date
            </button>
          </>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
