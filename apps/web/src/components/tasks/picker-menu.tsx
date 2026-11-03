import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import type { ReactNode } from "react";

export interface PickerOption {
  readonly id: string;
  readonly label: ReactNode;
}

export const CELL_BUTTON =
  "group/cell flex h-full w-full min-w-0 items-center px-3 text-left outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4";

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
  multi,
  onChange,
  options,
  selected,
}: {
  readonly children: ReactNode;
  readonly multi: boolean;
  readonly onChange: (ids: readonly string[]) => void;
  readonly options: readonly PickerOption[];
  readonly selected: readonly string[];
}) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger className={CELL_BUTTON}>
        {children}
      </DropdownMenuTrigger>
      <DropdownMenuContent className="max-h-80 w-56 overflow-y-auto">
        {options.map((option) => (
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
