import type { TaskField } from "@avazal/schema/tasks/tasks";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import { useTasks } from "@/components/tasks/tasks-context";
import { PART } from "@/components/tasks/views/chips/chip-part";
import { addDays } from "@/tasks/cells/task-date";

const DAYS = [
  { label: "Yesterday", offset: -1 },
  { label: "Today", offset: 0 },
  { label: "Tomorrow", offset: 1 },
  { label: "In a week", offset: 7 },
] as const;

export function ChipDate({
  date,
  field,
  label,
  onChange,
}: {
  readonly date: string;
  readonly field: TaskField;
  readonly label: string;
  readonly onChange: (date: string) => void;
}) {
  const { today } = useTasks();
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        aria-label={`${field.name} date, ${label}`}
        className={cn(PART, "px-2 font-medium text-ink")}
      >
        {label}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-40">
        {DAYS.map(({ label: day, offset }) => {
          const iso = addDays(today, offset);
          return (
            <DropdownMenuCheckboxItem
              checked={iso === date}
              key={day}
              onCheckedChange={() => onChange(iso)}
            >
              {day}
            </DropdownMenuCheckboxItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
