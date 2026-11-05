import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { type ReactNode, useState } from "react";
import { PickerSearch } from "@/components/tasks/picker-search";

export interface PickerOption {
  readonly id: string;
  readonly label: ReactNode;
  readonly text: string;
}

const toggled = (selected: readonly string[], id: string, multi: boolean) => {
  if (!multi) {
    return selected.includes(id) ? [] : [id];
  }
  return selected.includes(id)
    ? selected.filter((entry) => entry !== id)
    : [...selected, id];
};

export function PickerMenu({
  children,
  design,
  lane,
  multi,
  onChange,
  options,
  search,
  selected,
}: {
  readonly children: ReactNode;
  readonly design: string | undefined;
  readonly lane: string;
  readonly multi: boolean;
  readonly onChange: (ids: readonly string[]) => void;
  readonly options: readonly PickerOption[];
  readonly search?: string;
  readonly selected: readonly string[];
}) {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const shown = options.filter((option) =>
    option.text.toLowerCase().includes(needle)
  );
  return (
    <DropdownMenu
      modal={false}
      onOpenChange={(open) => {
        if (!open) {
          setQuery("");
        }
      }}
    >
      <DropdownMenuTrigger className={lane} data-design={design}>
        {children}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        alignOffset={8}
        className="max-h-80 w-60 overflow-y-auto"
      >
        {search === undefined ? null : (
          <>
            <PickerSearch label={search} onChange={setQuery} value={query} />
            <DropdownMenuSeparator />
          </>
        )}
        {shown.map((option) => (
          <DropdownMenuCheckboxItem
            checked={selected.includes(option.id)}
            closeOnClick={!multi}
            key={option.id}
            onCheckedChange={() =>
              onChange(toggled(selected, option.id, multi))
            }
          >
            {option.label}
          </DropdownMenuCheckboxItem>
        ))}
        {selected.length === 0 ? null : (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => onChange([])}>
              Clear
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
