import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { PART } from "@avazal/ui/lib/styles/table-toolbar/tool-class";
import type { FilterField } from "@avazal/ui/lib/table-toolbar/filter-field";
import { useTableToolbar } from "@avazal/ui/lib/table-toolbar/table-toolbar-context";
import { cn } from "@avazal/ui/lib/utils";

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
  readonly field: FilterField;
  readonly label: string;
  readonly onChange: (date: string) => void;
}) {
  const { dates } = useTableToolbar().meta;
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        aria-label={`${field.label} date, ${label}`}
        className={cn(PART, "px-2 font-medium text-ink")}
      >
        {label}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-40">
        {DAYS.map(({ label: day, offset }) => {
          const iso = dates.shift(dates.today, offset);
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
