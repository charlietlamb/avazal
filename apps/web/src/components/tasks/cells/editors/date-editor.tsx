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
import { dayOf, isoDayOf } from "@/tasks/cells/task-date";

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
  const selected = value._tag === "Date" ? dayOf(value.date) : undefined;
  return (
    <Popover onOpenChange={setOpen} open={open}>
      <PopoverTrigger className={lane} data-cell={cell} data-design={design}>
        {view}
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="p-2"
        data-design="todo-date-picker"
        sideOffset={4}
      >
        <Calendar
          defaultMonth={selected ?? dayOf(today)}
          mode="single"
          onSelect={(day) => {
            save(
              day === undefined
                ? EMPTY_VALUE
                : { _tag: "Date", date: isoDayOf(day) }
            );
            setOpen(false);
          }}
          selected={selected}
        />
      </PopoverContent>
    </Popover>
  );
}
