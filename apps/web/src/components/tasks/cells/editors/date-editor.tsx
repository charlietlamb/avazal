import { EMPTY_VALUE } from "@avazal/schema/tasks/tasks";
import { Calendar } from "@avazal/ui/components/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/overlays/popover";
import { useRef, useState } from "react";
import type { EditorProps } from "@/components/tasks/cells/editors/editor-props";
import { TypedDateField } from "@/components/tasks/cells/editors/typed-date-field";
import { useTasks } from "@/components/tasks/tasks-context";
import { dayOf, isoDayOf } from "@/tasks/cells/task-date";

export function DateEditor({
  cell,
  design,
  lane,
  opened = false,
  save,
  value,
  view,
}: EditorProps) {
  const { today } = useTasks("today");
  const [open, setOpen] = useState(opened);
  const typed = useRef<HTMLInputElement>(null);
  const selected = value._tag === "Date" ? dayOf(value.date) : undefined;
  const commit = (next: Parameters<typeof save>[0]) => {
    save(next);
    setOpen(false);
  };
  const pick = (date: string) => commit({ _tag: "Date", date });
  return (
    <Popover onOpenChange={setOpen} open={open}>
      <PopoverTrigger className={lane} data-cell={cell} data-design={design}>
        {view}
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="p-2"
        data-design="todo-date-picker"
        initialFocus={typed}
        sideOffset={4}
      >
        <TypedDateField inputRef={typed} onPick={pick} today={today} />
        <Calendar
          defaultMonth={selected ?? dayOf(today)}
          mode="single"
          onSelect={(day) =>
            day === undefined ? commit(EMPTY_VALUE) : pick(isoDayOf(day))
          }
          selected={selected}
        />
      </PopoverContent>
    </Popover>
  );
}
